import { and, asc, eq, gt, inArray } from "drizzle-orm";
import { db } from "@/db";
import { chapters, classes, downloads, drafts, events, locks, replies, type LicenseInfo } from "@/db/schema";
import { removeChapter } from "@/lib/clients/registry";
import { ApiError, fail } from "@/lib/http";
import { errorsFor } from "@/lib/schemas";
import { env } from "@/lib/env";
import { uploadSource } from "@/lib/clients/pipeline";
import { asUnavailable, UpstreamError } from "@/lib/upstream";
import { assertChapterId, assertClassCode, getClassRow } from "@/lib/service/classes";
import { delivery } from "@/lib/service/downloads";
import { fallbackCover, pickCover } from "../../../../../design/covers";
import { listTextbooks } from "@/lib/service/textbooks";
import type { ChapterProject, ChapterStatus } from "@/lib/types";

export type ChapterRow = typeof chapters.$inferSelect;

export const DEFAULT_LICENSE: LicenseInfo = { name: "Teacher-authored", redistributable: true };

/** Legal transitions from Ref 02, section 3. Used by tests and by assertStatus. */
export const TRANSITIONS: Record<ChapterStatus, ChapterStatus[]> = {
  created: ["sources_added"],
  sources_added: ["sources_added", "drafting"],
  drafting: ["draft_ready", "failed"],
  draft_ready: ["in_review", "approved", "drafting", "sources_added"],
  in_review: ["in_review", "approved", "drafting", "sources_added"],
  approved: ["building", "in_review", "sources_added"],
  building: ["built", "failed"],
  built: ["published", "approved", "in_review", "sources_added"],
  published: ["in_review", "building", "sources_added"],
  failed: ["drafting", "building", "sources_added", "approved"],
};

export async function activeLock(classCode: string, chapterId: string) {
  const [lock] = await db
    .select()
    .from(locks)
    .where(and(eq(locks.classCode, classCode), eq(locks.chapterId, chapterId), gt(locks.expiresAt, new Date())));
  return lock;
}

/** The cover to show and publish: the saved one, or for a chapter older than covers, one worked out from its id. */
export function coverOfRow(row: ChapterRow, subject: string): string | null {
  return row.cover ?? (row.sourceIds.length || row.publishedVersion ? fallbackCover(subject, row.chapterId) : null);
}

/** A cover for a chapter getting its first file, unlike the ones the class's other chapters have. */
async function newCover(row: ChapterRow): Promise<string> {
  const cls = await getClassRow(row.classCode);
  const others = await db.select().from(chapters).where(eq(chapters.classCode, row.classCode)).orderBy(asc(chapters.createdAt), asc(chapters.chapterId));
  const taken = others.filter((o) => o.chapterId !== row.chapterId).flatMap((o) => coverOfRow(o, cls.subject) ?? []);
  return pickCover(cls.subject, taken);
}

export async function toProject(row: ChapterRow): Promise<ChapterProject> {
  const lock = await activeLock(row.classCode, row.chapterId);
  const [source] = row.linkedFrom ? await db.select({ name: classes.name }).from(classes).where(eq(classes.classCode, row.linkedFrom)) : [];
  const [cls] = await db.select({ subject: classes.subject }).from(classes).where(eq(classes.classCode, row.classCode));
  const cover = coverOfRow(row, cls?.subject ?? "");
  return {
    classCode: row.classCode,
    chapterId: row.chapterId,
    title: row.title,
    ...(cover ? { cover } : {}),
    status: row.status as ChapterStatus,
    sourceIds: row.sourceIds,
    draftRevision: row.draftRevision,
    ...(row.publishedVersion ? { publishedVersion: row.publishedVersion, delivery: await delivery(row.classCode, row.chapterId, row.publishedVersion) } : {}),
    ...(row.textbookId && row.textbookNumber ? { textbook: { id: row.textbookId, number: row.textbookNumber } } : {}),
    ...(row.linkedFrom ? { linkedFrom: { classCode: row.linkedFrom, ...(source ? { name: source.name } : {}) } } : {}),
    ...(lock ? { lock: { holder: lock.holder, expiresAt: lock.expiresAt.toISOString(), ...(lock.userName ? { holderName: lock.userName } : {}) } } : {}),
    ...(row.job ? { job: row.job } : {}),
    license: row.license,
    ...(row.error ? { error: row.error } : {}),
  };
}

export async function getChapterRow(classCode: string, chapterId: string): Promise<ChapterRow> {
  assertClassCode(classCode);
  assertChapterId(chapterId);
  const [row] = await db.select().from(chapters).where(and(eq(chapters.classCode, classCode), eq(chapters.chapterId, chapterId)));
  if (!row) throw fail.notFound(`There is no chapter ${chapterId} in class ${classCode}.`);
  return row;
}

export async function setChapter(classCode: string, chapterId: string, patch: Partial<typeof chapters.$inferInsert>) {
  const [row] = await db
    .update(chapters)
    .set({ ...patch, updatedAt: new Date() })
    .where(and(eq(chapters.classCode, classCode), eq(chapters.chapterId, chapterId)))
    .returning();
  return row;
}

export async function listChapters(classCode: string): Promise<ChapterProject[]> {
  await getClassRow(classCode);
  const rows = await db.select().from(chapters).where(eq(chapters.classCode, classCode)).orderBy(asc(chapters.updatedAt));
  const added = [...rows].sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime() || a.chapterId.localeCompare(b.chapterId)).map((r) => r.chapterId);
  return Promise.all(rows.map(async (r) => ({ ...(await toProject(r)), number: added.indexOf(r.chapterId) + 1 })));
}

export function parseLicense(raw: unknown): LicenseInfo {
  if (raw === undefined) return DEFAULT_LICENSE;
  const l = raw as Record<string, unknown>;
  const ok = l && typeof l.name === "string" && l.name.trim() && typeof l.redistributable === "boolean";
  if (!ok) throw fail.validation("The licence needs a name and a redistributable yes/no.", [{ path: "/license", message: "name and redistributable are required" }]);
  return {
    name: (l.name as string).trim(),
    redistributable: l.redistributable as boolean,
    ...(typeof l.attribution === "string" && l.attribution.trim() ? { attribution: l.attribution.trim() } : {}),
  };
}

/** The textbook chapter a new chapter is for. Each line of a book's list holds one chapter of the class. */
async function parsePlace(classCode: string, raw: unknown): Promise<{ id: string; number: number }> {
  const p = (raw ?? {}) as { id?: unknown; number?: unknown };
  const book = (await listTextbooks(classCode)).find((b) => b.id === p.id);
  const line = book?.chapters.find((c) => c.number === p.number);
  if (!book || !line) throw fail.validation("Choose a chapter of one of the class's textbooks.", [{ path: "/textbook", message: "is not a chapter of a textbook of this class" }]);
  const [taken] = await db.select({ title: chapters.title }).from(chapters)
    .where(and(eq(chapters.classCode, classCode), eq(chapters.textbookId, book.id), eq(chapters.textbookNumber, line.number)));
  if (taken) throw fail.conflict(`Chapter ${line.number} of ${book.title} has already been added, as "${taken.title}".`);
  return { id: book.id, number: line.number };
}

export async function createChapter(classCode: string, body: unknown): Promise<ChapterProject> {
  await getClassRow(classCode);
  const b = (body ?? {}) as Record<string, unknown>;
  const errors = errorsFor("common.schema.json#/$defs/ChapterId", b.chapterId).map((e) => ({ path: "/chapterId", message: e.message }));
  if (typeof b.title !== "string" || !b.title.trim()) errors.push({ path: "/title", message: "is required" });
  if (errors.length) throw fail.validation("The chapter details are not valid.", errors);
  const license = parseLicense(b.license);
  const place = b.textbook === undefined ? null : await parsePlace(classCode, b.textbook);
  // Chapter ids only need to be unique within a class: packs are stored per class in the registry (layout v2, plan 6.12).
  const inserted = await db
    .insert(chapters)
    .values({ classCode, chapterId: b.chapterId as string, title: (b.title as string).trim(), license, ...(place ? { textbookId: place.id, textbookNumber: place.number } : {}) })
    .onConflictDoNothing()
    .returning();
  if (!inserted.length) throw fail.conflict(`A chapter called ${b.chapterId} already exists in this class.`);
  return toProject(inserted[0]);
}

export async function getChapter(classCode: string, chapterId: string): Promise<ChapterProject> {
  return toProject(await getChapterRow(classCode, chapterId));
}

/**
 * Deletes a chapter with its drafts, lock, and the learner questions and replies about it, and takes its packs out of the
 * registry (learners who already installed it keep their copy). Registry first: if it cannot be reached nothing is deleted.
 * A chapter that is being drafted or built cannot be deleted, because the pipeline would write into it afterwards.
 */
export async function deleteChapter(classCode: string, chapterId: string): Promise<{ title: string }> {
  const row = await getChapterRow(classCode, chapterId);
  if ((row.status === "drafting" || row.status === "building")) {
    throw fail.conflict("This chapter is being drafted or built. Wait for it to finish, then delete it.");
  }
  try {
    await removeChapter(classCode, chapterId);
  } catch (e) {
    asUnavailable(e, "registry");
  }
  await db.transaction(async (tx) => {
    const asked = tx.select({ id: events.eventId }).from(events).where(and(eq(events.classCode, classCode), eq(events.chapterId, chapterId)));
    await tx.delete(replies).where(and(eq(replies.classCode, classCode), inArray(replies.eventId, asked)));
    await tx.delete(events).where(and(eq(events.classCode, classCode), eq(events.chapterId, chapterId)));
    await tx.delete(locks).where(and(eq(locks.classCode, classCode), eq(locks.chapterId, chapterId)));
    await tx.delete(drafts).where(and(eq(drafts.classCode, classCode), eq(drafts.chapterId, chapterId)));
    await tx.delete(downloads).where(and(eq(downloads.classCode, classCode), eq(downloads.chapterId, chapterId)));
    await tx.delete(chapters).where(and(eq(chapters.classCode, classCode), eq(chapters.chapterId, chapterId)));
  });
  return { title: row.title };
}

const SOURCE_STATES: ChapterStatus[] = ["created", "sources_added", "failed"];

function upstreamToApi(e: unknown): never {
  if (e instanceof ApiError) throw e;
  if (e instanceof UpstreamError) {
    const { status, detail } = e.problem;
    if (status === 413) throw new ApiError(413, "payload_too_large", detail ?? "The file is too large.");
    if (status === 415) throw new ApiError(415, "unsupported_media", detail ?? "Upload a PDF or paste text.");
  }
  throw new ApiError(503, "upstream_unavailable", "The pipeline is not available right now. Try again in a minute.");
}

/** A copy published from another class has no draft of its own: it is drafted, built and published at the original. */
export function refuseCopy(row: ChapterRow) {
  if (row.linkedFrom) throw fail.conflict("This chapter is a copy published from another class. Change it there and publish it again.");
}

export async function addSource(classCode: string, chapterId: string, req: Request): Promise<ChapterProject> {
  const row = await getChapterRow(classCode, chapterId);
  refuseCopy(row);
  if (!SOURCE_STATES.includes(row.status as ChapterStatus)) {
    throw fail.conflict("Sources can only be added before a draft is generated, or after a failed draft.");
  }
  const limit = env().maxUploadMb * 1024 * 1024;
  const declared = Number(req.headers.get("content-length") ?? 0);
  if (declared > limit + 64 * 1024) throw new ApiError(413, "payload_too_large", `The file is larger than ${env().maxUploadMb} MB.`);
  let form: FormData;
  try {
    form = await req.formData();
  } catch {
    throw fail.validation("Send the file as multipart/form-data with a field called file.");
  }
  const file = form.get("file");
  if (!(file instanceof File)) throw fail.validation("Send the file as multipart/form-data with a field called file.", [{ path: "/file", message: "is required" }]);
  if (file.size > limit) throw new ApiError(413, "payload_too_large", `The file is larger than ${env().maxUploadMb} MB.`);
  let sourceId: string;
  try {
    sourceId = (await uploadSource(file, file.name || "upload")).sourceId;
  } catch (e) {
    upstreamToApi(e);
  }
  const updated = await setChapter(classCode, chapterId, {
    sourceIds: [...row.sourceIds, sourceId],
    ...(row.cover ? {} : { cover: await newCover(row) }),
    status: "sources_added",
    error: null,
  });
  return toProject(updated);
}

export { upstreamToApi };
