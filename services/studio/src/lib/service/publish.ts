import { and, asc, count, eq, inArray, ne } from "drizzle-orm";
import { db } from "@/db";
import { chapters, classes, classMembers } from "@/db/schema";
import { requireClassRole, type Actor } from "@/lib/auth/core";
import { fail, ApiError } from "@/lib/http";
import { log } from "@/lib/log";
import { downloadArtifact } from "@/lib/clients/pipeline";
import { assignChapter, registryVersion, uploadPack } from "@/lib/clients/registry";
import { UpstreamError } from "@/lib/upstream";
import { emailChapter } from "@/lib/service/announce";
import { assertClassCode, getClassRow } from "@/lib/service/classes";
import { coverOfRow, getChapterRow, refuseCopy, setChapter, type ChapterRow } from "@/lib/service/chapters";
import { addTextbook, listTextbooks, saveTextbook, textbookId } from "@/lib/service/textbooks";
import type { PublishTargets, Textbook } from "@/lib/types";

export type PublishResult = {
  chapterId: string;
  version: number;
  manifestUrl: string;
  /** The other classes it reached, and those it did not. The class it was built in has it either way. */
  also: { classCode: string; name: string; version: number }[];
  failed: { classCode: string; name: string; detail: string }[];
  /** How many students are being emailed about it. 0 when the server has no mail settings. */
  emailed: number;
};

/** Registry says the version is stale: refresh publishedVersion and ask the teacher to rebuild. */
async function handleStale(classCode: string, chapterId: string): Promise<never> {
  let latest = 0;
  try {
    latest = await registryVersion(classCode, chapterId);
  } catch {
    log("warn", "could not refresh registry version", undefined, { classCode, chapterId });
  }
  await setChapter(classCode, chapterId, { status: "approved", ...(latest ? { publishedVersion: latest } : {}) });
  throw fail.conflict(
    latest
      ? `The registry already has version ${latest}. Build the chapter again so it becomes version ${latest + 1}.`
      : "The registry rejected this version. Build the chapter again.",
  );
}

type ClassRow = typeof classes.$inferSelect;

/** Why this chapter cannot be copied into a class, or null. A class's own chapter is never overwritten. */
async function blockedBy(source: ChapterRow, target: ClassRow): Promise<"own_chapter" | "same_textbook_chapter" | null> {
  const theirs = await db.select().from(chapters).where(eq(chapters.classCode, target.classCode));
  const same = theirs.find((c) => c.chapterId === source.chapterId);
  if (same && same.linkedFrom !== source.classCode) return "own_chapter";
  if (!source.textbookId) return null;
  const title = (await listTextbooks(source.classCode)).find((b) => b.id === source.textbookId)?.title.toLowerCase();
  const book = (await listTextbooks(target.classCode)).find((b) => b.title.toLowerCase() === title);
  const clash = book && theirs.some((c) => c.chapterId !== source.chapterId && c.textbookId === book.id && c.textbookNumber === source.textbookNumber);
  return clash ? "same_textbook_chapter" : null;
}

/** The classes this chapter could also be published to: same language, and the person teaches them. */
export async function publishTargets(classCode: string, chapterId: string, actor: Actor): Promise<PublishTargets> {
  const row = await getChapterRow(classCode, chapterId);
  const cls = await getClassRow(classCode);
  const mine = actor.role === "admin" ? null
    : (await db.select({ c: classMembers.classCode }).from(classMembers).where(and(eq(classMembers.userId, actor.userId), eq(classMembers.role, "teacher")))).map((m) => m.c);
  const others = mine && !mine.length ? [] : await db.select().from(classes)
    .where(and(eq(classes.language, cls.language), ne(classes.classCode, classCode), ...(mine ? [inArray(classes.classCode, mine)] : [])))
    .orderBy(asc(classes.grade), asc(classes.name));
  const sizes = await db.select({ classCode: classMembers.classCode, n: count() }).from(classMembers)
    .where(eq(classMembers.role, "student")).groupBy(classMembers.classCode);
  const students = (code: string) => sizes.find((s) => s.classCode === code)?.n ?? 0;
  const copies = new Set((await db.select({ c: chapters.classCode }).from(chapters)
    .where(and(eq(chapters.chapterId, row.chapterId), eq(chapters.linkedFrom, classCode)))).map((c) => c.c));
  const targets = await Promise.all(others.map(async (o) => {
    const blocked = await blockedBy(row, o);
    return { classCode: o.classCode, name: o.name, students: students(o.classCode), linked: copies.has(o.classCode), ...(blocked ? { blocked } : {}) };
  }));
  // The classes a teacher most likely means come first: those of the same subject, then the rest; ones that cannot take it last.
  const rank = new Map(others.map((o) => [o.classCode, o.subject === cls.subject ? 0 : 1]));
  targets.sort((a, b) => Number(!!a.blocked) - Number(!!b.blocked) || rank.get(a.classCode)! - rank.get(b.classCode)!);
  return { students: students(classCode), targets };
}

/** Every extra class is checked before anything is published, so a wrong choice publishes nothing. */
async function checkTargets(row: ChapterRow, raw: unknown, actor: Actor): Promise<ClassRow[]> {
  if (raw === undefined) return [];
  if (!Array.isArray(raw) || raw.length > 20 || !raw.every((c) => typeof c === "string")) {
    throw fail.validation("alsoTo is a list of class codes.", [{ path: "/alsoTo", message: "must be a list of up to 20 class codes" }]);
  }
  const language = (await getClassRow(row.classCode)).language;
  const targets: ClassRow[] = [];
  for (const code of new Set(raw as string[])) {
    if (code === row.classCode) continue;
    assertClassCode(code);
    await requireClassRole(actor, code, "teacher");
    const target = await getClassRow(code);
    if (target.language !== language) throw fail.conflict(`${target.name} is taught in another language, so it needs its own chapter.`);
    const blocked = await blockedBy(row, target);
    if (blocked === "own_chapter") throw fail.conflict(`${target.name} already has its own chapter called ${row.chapterId}.`);
    if (blocked) throw fail.conflict(`${target.name} already has a different chapter at that place in the textbook.`);
    targets.push(target);
  }
  return targets;
}

/** Gives a class the textbook the chapter belongs to (matched by its title) and returns the book's id there. */
async function bookIn(target: string, source: Textbook): Promise<string> {
  const books = await listTextbooks(target);
  const same = books.find((b) => b.title.toLowerCase() === source.title.toLowerCase());
  if (!same) return (await addTextbook(target, { ...source, id: textbookId(source.title, books.map((b) => b.id)) })).id;
  // A shorter list there gets the missing lines, so every chapter has its place.
  const missing = source.chapters.slice(same.chapters.length);
  if (missing.length) await saveTextbook(target, { ...same, chapters: [...same.chapters, ...missing] });
  return same.id;
}

type Extra = { changelog?: string; announce?: boolean; cover?: string };

async function copyTo(target: ClassRow, row: ChapterRow, zip: ArrayBuffer, book: Textbook | undefined, extra: Extra): Promise<number> {
  const textbook = book && row.textbookNumber ? { textbookId: await bookIn(target.classCode, book), number: row.textbookNumber } : {};
  const info = await uploadPack(target.classCode, zip, true);
  await assignChapter(target.classCode, row.chapterId, { version: info.version, ...extra, ...textbook });
  const copy = {
    title: row.title,
    cover: extra.cover ?? null,
    status: "published",
    publishedVersion: info.version,
    license: row.license,
    textbookId: textbook.textbookId ?? null,
    textbookNumber: textbook.number ?? null,
    linkedFrom: row.classCode,
    error: null,
    updatedAt: new Date(),
  };
  await db.insert(chapters).values({ classCode: target.classCode, chapterId: row.chapterId, ...copy })
    .onConflictDoUpdate({ target: [chapters.classCode, chapters.chapterId], set: copy });
  return info.version;
}

const problemOf = (e: unknown) =>
  e instanceof ApiError ? e.message : e instanceof UpstreamError ? `The registry did not accept it (${e.problem.code ?? e.problem.status}).` : "It could not be published.";

export async function publish(classCode: string, chapterId: string, body: unknown, actor: Actor): Promise<PublishResult> {
  const row = await getChapterRow(classCode, chapterId);
  refuseCopy(row);
  // A published chapter whose pack is still the built one can be sent again, to reach more classes; nothing changes here.
  const again = row.status === "published" && row.buildVersion === row.publishedVersion;
  if (!(row.status === "built" || again) || row.job?.kind !== "build") throw fail.conflict(`Only a built chapter can be published, and this chapter is ${row.status}.`);
  const b = (body ?? {}) as { changelog?: unknown; alsoTo?: unknown; announce?: unknown };
  const changelog = typeof b.changelog === "string" ? b.changelog.trim() || undefined : undefined;
  const cover = coverOfRow(row, (await getClassRow(classCode)).subject);
  // The cover travels with the chapter, so every class it goes to shows the same one.
  const extra: Extra = { ...(changelog ? { changelog } : {}), ...(b.announce === true ? { announce: true } : {}), ...(cover ? { cover } : {}) };
  const targets = await checkTargets(row, b.alsoTo, actor);
  const book = row.textbookId ? (await listTextbooks(classCode)).find((t) => t.id === row.textbookId) : undefined;

  let zip: ArrayBuffer;
  try {
    zip = await downloadArtifact(row.job.jobId);
  } catch (e) {
    if (e instanceof UpstreamError && e.problem.status === 409) throw fail.conflict("The pipeline has not finished this pack yet.");
    throw new ApiError(503, "upstream_unavailable", "The pack could not be downloaded from the pipeline. Try again in a minute.");
  }

  let version: number;
  let manifestUrl: string;
  try {
    const info = await uploadPack(classCode, zip);
    version = info.version;
    manifestUrl = info.manifestUrl;
    await assignChapter(classCode, chapterId, { version, ...extra, ...(book && row.textbookNumber ? { textbookId: book.id, number: row.textbookNumber } : {}) });
  } catch (e) {
    if (e instanceof UpstreamError && e.problem.status === 409) return handleStale(classCode, chapterId);
    const detail = e instanceof UpstreamError ? ` (${e.problem.code ?? e.problem.status})` : "";
    throw new ApiError(503, "upstream_unavailable", `The registry did not accept the pack${detail}. Nothing was published; try again in a minute.`);
  }
  await setChapter(classCode, chapterId, { status: "published", publishedVersion: version, error: null, ...(again ? {} : { publishedRevision: row.draftRevision }) });

  const result: PublishResult = { chapterId, version, manifestUrl, also: [], failed: [], emailed: 0 };
  // The classes whose students now have something new, to be told by email. Sending the same pack on tells only the new ones.
  const news = again ? [] : [{ classCode, updated: row.publishedVersion !== null }];
  for (const target of targets) {
    const named = { classCode: target.classCode, name: target.name };
    try {
      const [had] = await db.select({ v: chapters.publishedVersion }).from(chapters)
        .where(and(eq(chapters.classCode, target.classCode), eq(chapters.chapterId, row.chapterId)));
      const theirs = await copyTo(target, row, zip, book, extra);
      result.also.push({ ...named, version: theirs });
      if (had?.v !== theirs) news.push({ classCode: target.classCode, updated: !!had?.v });
    } catch (e) {
      log("warn", "publishing to another class failed", undefined, { classCode: target.classCode, chapterId, error: problemOf(e) });
      result.failed.push({ ...named, detail: problemOf(e) });
    }
  }
  try {
    result.emailed = await emailChapter({
      to: news, chapterId, title: row.title, cover: cover ?? undefined, note: changelog, teacher: actor.via === "session" ? actor.name : undefined,
    });
  } catch (e) {
    // The chapter is published either way; only the message about it is missing.
    log("error", "new-chapter emails could not be prepared", undefined, { classCode, chapterId, error: e instanceof Error ? e.message.slice(0, 200) : "unknown" });
  }
  return result;
}
