import { and, eq, inArray, sql } from "drizzle-orm";
import { db } from "@/db";
import { chapters, classMembers, classes, commonsSaves, commonsTerms } from "@/db/schema";
import { newId, requireApproved, requireClassRole, type Actor } from "@/lib/auth/core";
import { fail } from "@/lib/http";
import { latestDraft } from "@/lib/service/draft";
import { listClasses } from "@/lib/service/classes";
import type { Commons, CommonsChapter, CommonsCandidate, CommonsTerm, Draft } from "@/lib/types";

/**
 * Glossary Commons: locked glossary terms that teachers share with colleagues in the same studio. Everyone on the staff can
 * read and save them; only a teacher of the class can share its terms; only an admin marks a term as checked.
 */

const clean = (s: string) => s.normalize("NFC").trim().replace(/\s+/g, " ");
/** The same word pair in the same language is one term, however it was capitalised. */
export const termKey = (language: string, en: string, localized: string) => [language, clean(en).toLowerCase(), clean(localized)].join("\u001f");

/** Chapters that can take a new glossary term right now (the states a draft can be edited in). */
const EDITABLE = new Set(["draft_ready", "in_review", "approved", "built", "published"]);
const MAX_SHARE = 200;

function occurrencesIn(d: Draft, localized: string): number {
  const needle = clean(localized);
  if (!needle) return 0;
  let n = 0;
  for (const p of d.content.paragraphs) for (const s of p.sentences) n += s.standard.normalize("NFC").split(needle).length - 1;
  return n;
}

export async function commons(actor: Actor): Promise<Commons> {
  requireApproved(actor);
  const mineClasses = new Map((await listClasses(actor)).map((c) => [c.classCode, c]));
  const teaches = new Set(actor.role === "admin" ? mineClasses.keys() : (await db.select({ c: classMembers.classCode }).from(classMembers)
    .where(and(eq(classMembers.userId, actor.userId), eq(classMembers.role, "teacher")))).map((r) => r.c));

  // Usage is counted over every chapter in the studio; only totals leave this function, never whose chapters they are.
  const all = await db.select({ classCode: chapters.classCode, chapterId: chapters.chapterId, title: chapters.title, status: chapters.status, updatedAt: chapters.updatedAt })
    .from(chapters).where(sql`${chapters.draftRevision} > 0`);
  all.sort((a, b) => b.updatedAt.getTime() - a.updatedAt.getTime());
  const loaded = await Promise.all(all.map(async (c) => ({ ...c, draft: await latestDraft(c.classCode, c.chapterId) })));

  const usage = new Map<string, { chapters: number; occurrences: number }>();
  const own: CommonsChapter[] = [];
  const candidates = new Map<string, CommonsCandidate>();
  for (const c of loaded) {
    if (!c.draft) continue;
    const language = c.draft.content.targetLanguage;
    const seen = new Set<string>();
    for (const term of c.draft.glossary.terms) {
      const key = termKey(language, term.en, term.localized);
      if (seen.has(key)) continue;
      seen.add(key);
      const u = usage.get(key) ?? { chapters: 0, occurrences: 0 };
      usage.set(key, { chapters: u.chapters + 1, occurrences: u.occurrences + occurrencesIn(c.draft, term.localized) });
      if (term.status === "locked" && teaches.has(c.classCode) && !candidates.has(key)) {
        candidates.set(key, { classCode: c.classCode, chapterId: c.chapterId, chapterTitle: c.title, termId: term.id, language, en: term.en, localized: term.localized, definition: term.definition });
      }
    }
    const klass = mineClasses.get(c.classCode);
    if (klass) {
      own.push({
        classCode: c.classCode, className: klass.name, chapterId: c.chapterId, title: c.title, language,
        terms: c.draft.glossary.terms.length,
        locked: c.draft.glossary.terms.filter((x) => x.status === "locked").length,
        canAdd: teaches.has(c.classCode) && EDITABLE.has(c.status),
      });
    }
  }

  const rows = await db.select().from(commonsTerms);
  const saved = new Set((await db.select({ id: commonsSaves.termId }).from(commonsSaves).where(eq(commonsSaves.userId, actor.userId))).map((r) => r.id));
  const terms: CommonsTerm[] = rows.map((r) => ({
    id: r.id, language: r.language, en: r.en, localized: r.localized, definition: r.definition, example: r.example,
    subject: r.subject, grade: r.grade, sharedBy: r.userName, sharedAt: r.sharedAt.toISOString(),
    mine: r.userId === actor.userId, saved: saved.has(r.id), verified: r.verifiedAt !== null,
    usage: usage.get(r.key) ?? { chapters: 0, occurrences: 0 },
  }));
  const taken = new Set(rows.map((r) => r.key));
  return { terms, chapters: own, shareable: [...candidates].filter(([key]) => !taken.has(key)).map(([, v]) => v) };
}

type Pick = { classCode: string; chapterId: string; termId: string };

/** Shares locked terms. The text is read from the chapter's latest draft, never from the request. */
export async function shareTerms(actor: Actor, body: unknown): Promise<{ shared: number }> {
  requireApproved(actor);
  const items = (body as { items?: unknown } | null)?.items;
  const valid = Array.isArray(items) && items.length >= 1 && items.length <= MAX_SHARE
    && items.every((x): x is Pick => !!x && typeof x.classCode === "string" && typeof x.chapterId === "string" && typeof x.termId === "string");
  if (!valid) throw fail.validation(`items must list 1 to ${MAX_SHARE} terms, each with classCode, chapterId and termId.`, [{ path: "/items", message: "is required" }]);
  const picks = items as Pick[];
  const codes = [...new Set(picks.map((p) => p.classCode))];
  for (const code of codes) await requireClassRole(actor, code, "teacher");
  const klass = new Map((await db.select().from(classes).where(inArray(classes.classCode, codes))).map((c) => [c.classCode, c]));

  const drafts = new Map<string, Draft | null>();
  const values = [];
  for (const [i, p] of picks.entries()) {
    const at = `${p.classCode}/${p.chapterId}`;
    if (!drafts.has(at)) drafts.set(at, await latestDraft(p.classCode, p.chapterId));
    const d = drafts.get(at);
    const term = d?.glossary.terms.find((x) => x.id === p.termId);
    const c = klass.get(p.classCode);
    if (!d || !term || !c) throw fail.validation("One of those terms is not in the chapter any more. Reload the page.", [{ path: `/items/${i}`, message: "not found" }]);
    if (term.status !== "locked") throw fail.validation(`Lock "${term.en}" in its chapter before sharing it.`, [{ path: `/items/${i}`, message: "is not locked" }]);
    const language = d.content.targetLanguage;
    values.push({
      id: newId(), key: termKey(language, term.en, term.localized), language, en: clean(term.en), localized: clean(term.localized),
      definition: term.definition, example: term.example, subject: c.subject, grade: c.grade, userId: actor.userId, userName: actor.name,
    });
  }
  const inserted = await db.insert(commonsTerms).values(values).onConflictDoNothing().returning({ id: commonsTerms.id });
  return { shared: inserted.length };
}

async function termRow(id: string) {
  const [row] = await db.select().from(commonsTerms).where(eq(commonsTerms.id, id));
  if (!row) throw fail.notFound("That shared term no longer exists.");
  return row;
}

/** The person who shared a term, or an admin, takes it back out. Chapters that already copied it keep their copy. */
export async function withdrawTerm(actor: Actor, id: string): Promise<void> {
  const row = await termRow(id);
  if (actor.role !== "admin" && row.userId !== actor.userId) throw fail.notFound("That shared term no longer exists.");
  await db.transaction(async (tx) => {
    await tx.delete(commonsSaves).where(eq(commonsSaves.termId, id));
    await tx.delete(commonsTerms).where(eq(commonsTerms.id, id));
  });
}

export async function setSaved(actor: Actor, id: string, saved: boolean): Promise<void> {
  requireApproved(actor);
  await termRow(id);
  if (saved) await db.insert(commonsSaves).values({ userId: actor.userId, termId: id }).onConflictDoNothing();
  else await db.delete(commonsSaves).where(and(eq(commonsSaves.userId, actor.userId), eq(commonsSaves.termId, id)));
}

export async function setVerified(id: string, body: unknown): Promise<void> {
  const verified = (body as { verified?: unknown } | null)?.verified;
  if (typeof verified !== "boolean") throw fail.validation("verified must be true or false.", [{ path: "/verified", message: "is required" }]);
  await termRow(id);
  await db.update(commonsTerms).set({ verifiedAt: verified ? new Date() : null }).where(eq(commonsTerms.id, id));
}
