import { and, asc, desc, eq, lte, or } from "drizzle-orm";
import { db } from "@/db";
import { chapters, drafts, locks } from "@/db/schema";
import { ApiError, fail } from "@/lib/http";
import type { Actor } from "@/lib/auth/core";
import { errorsFor } from "@/lib/schemas";
import { activeLock, getChapterRow, toProject } from "@/lib/service/chapters";
import { allErrors, applySentenceStatus, approvalBlockers, markVerified } from "@/lib/service/draft-rules";
import type { Baseline, ChapterProject, Draft, LockView } from "@/lib/types";

const LEASE_MS = 10 * 60 * 1000;

export async function latestDraft(classCode: string, chapterId: string): Promise<Draft | null> {
  const [row] = await db
    .select()
    .from(drafts)
    .where(and(eq(drafts.classCode, classCode), eq(drafts.chapterId, chapterId)))
    .orderBy(desc(drafts.revision))
    .limit(1);
  return row ? (row.body as unknown as Draft) : null;
}

export async function readDraft(classCode: string, chapterId: string): Promise<Draft> {
  await getChapterRow(classCode, chapterId);
  const draft = await latestDraft(classCode, chapterId);
  if (!draft) throw fail.notFound("This chapter has no draft yet. Upload a source and generate one.");
  return draft;
}

async function draftAt(classCode: string, chapterId: string, revision?: number | null): Promise<Draft | null> {
  const where = and(eq(drafts.classCode, classCode), eq(drafts.chapterId, chapterId), ...(revision ? [eq(drafts.revision, revision)] : []));
  // No recorded revision (chapters drafted before baselines were kept): the oldest stored draft is the AI's.
  const [row] = await db.select().from(drafts).where(where).orderBy(asc(drafts.revision)).limit(1);
  return row ? (row.body as unknown as Draft) : null;
}

function toBaseline(d: Draft): Baseline {
  const sentences: Baseline["sentences"] = {};
  for (const p of d.content.paragraphs) for (const s of p.sentences) sentences[s.id] = { standard: s.standard, simple: s.simple };
  return { revision: d.revision, sentences };
}

/** The AI draft and the last published draft, as sentence texts. Either is absent when it does not exist. */
export async function baselines(classCode: string, chapterId: string): Promise<{ ai?: Baseline; published?: Baseline }> {
  const row = await getChapterRow(classCode, chapterId);
  if (!row.draftRevision) throw fail.notFound("This chapter has no draft yet. Upload a source and generate one.");
  const ai = await draftAt(classCode, chapterId, row.aiRevision);
  const published = row.publishedRevision ? await draftAt(classCode, chapterId, row.publishedRevision) : null;
  return { ...(ai ? { ai: toBaseline(ai) } : {}), ...(published ? { published: toBaseline(published) } : {}) };
}

export const etag = (revision: number) => `"${revision}"`;

export function parseIfMatch(header: string | null): number {
  const m = /^(?:W\/)?"?(\d+)"?$/.exec((header ?? "").trim());
  if (!m) throw fail.validation("Send If-Match with the revision from your last read, in quotes.", [{ path: "If-Match", message: "is required" }]);
  return Number(m[1]);
}

// ---------------------------------------------------------------- lock

export async function acquireLock(classCode: string, chapterId: string, holder: unknown, actor?: Actor): Promise<LockView> {
  const row = await getChapterRow(classCode, chapterId);
  if (typeof holder !== "string" || !holder.trim() || holder.length > 100) {
    throw fail.validation("holder must be a short id for this browser tab.", [{ path: "/holder", message: "is required" }]);
  }
  const now = new Date();
  const who = actor && (actor.via === "session" || actor.via === "token") ? { userId: actor.userId, userName: actor.name } : { userId: null, userName: null };
  const [lock] = await db
    .insert(locks)
    .values({ classCode, chapterId, holder, ...who, expiresAt: new Date(now.getTime() + LEASE_MS) })
    .onConflictDoUpdate({
      target: [locks.classCode, locks.chapterId],
      set: { holder, ...who, expiresAt: new Date(now.getTime() + LEASE_MS) },
      setWhere: or(eq(locks.holder, holder), lte(locks.expiresAt, now)),
    })
    .returning();
  if (!lock) {
    const current = await activeLock(classCode, chapterId);
    const by = current?.userName ? `${current.userName} has` : "Another editor has";
    throw fail.locked(
      `${by} this chapter open until ${current?.expiresAt.toISOString() ?? "later"}. You can take over after that.`,
      { holder: current?.holder, expiresAt: current?.expiresAt.toISOString(), ...(current?.userName ? { holderName: current.userName } : {}) },
    );
  }
  if (row.status === "draft_ready") await db.update(chapters).set({ status: "in_review", updatedAt: now }).where(and(eq(chapters.classCode, classCode), eq(chapters.chapterId, chapterId), eq(chapters.status, "draft_ready")));
  return { holder: lock.holder, expiresAt: lock.expiresAt.toISOString(), ...(lock.userName ? { holderName: lock.userName } : {}) };
}

export async function releaseLock(classCode: string, chapterId: string, holder: string | null) {
  await getChapterRow(classCode, chapterId);
  if (!holder) throw fail.validation("holder is required.", [{ path: "holder", message: "is required" }]);
  await db.delete(locks).where(and(eq(locks.classCode, classCode), eq(locks.chapterId, chapterId), eq(locks.holder, holder)));
}

// ---------------------------------------------------------------- save

const EDITABLE = ["draft_ready", "in_review", "approved", "built", "published"];

export async function saveDraft(classCode: string, chapterId: string, headers: { ifMatch: string | null; holder: string | null }, body: unknown): Promise<Draft> {
  const row = await getChapterRow(classCode, chapterId);
  const lock = await activeLock(classCode, chapterId);
  if (!lock || !headers.holder || lock.holder !== headers.holder) {
    throw fail.locked(lock ? `Another editor holds this chapter until ${lock.expiresAt.toISOString()}.` : "Take the editing lock before saving.", {
      holder: lock?.holder,
      expiresAt: lock?.expiresAt.toISOString(),
    });
  }
  if (!row.draftRevision) throw fail.notFound("This chapter has no draft yet.");
  if (!EDITABLE.includes(row.status)) throw fail.conflict(`The draft cannot be edited while the chapter is ${row.status}.`);
  const expected = parseIfMatch(headers.ifMatch);
  if (expected !== row.draftRevision) throw fail.conflict(`Someone saved a newer revision (${row.draftRevision}). Reload before saving.`);
  const schemaErrors = errorsFor("draft.schema.json", body);
  if (schemaErrors.length) throw fail.validation("The draft does not match the draft schema.", schemaErrors);
  const next = body as Draft;
  const prev = await readDraft(classCode, chapterId);
  const errors = allErrors(prev, next);
  if (errors.length) throw fail.validation("Some edits are not allowed or are incomplete.", errors);

  return db.transaction(async (tx) => {
    const [fresh] = await tx
      .select()
      .from(chapters)
      .where(and(eq(chapters.classCode, classCode), eq(chapters.chapterId, chapterId)))
      .for("update");
    if (fresh.draftRevision !== expected) throw fail.conflict(`Someone saved a newer revision (${fresh.draftRevision}). Reload before saving.`);
    const revision = fresh.draftRevision + 1;
    const saved: Draft = { ...applySentenceStatus(prev, next), revision, review: { status: "in_review" } };
    await tx.insert(drafts).values({ classCode, chapterId, revision, body: saved as unknown as Record<string, unknown> });
    await tx
      .update(chapters)
      .set({ status: "in_review", draftRevision: revision, updatedAt: new Date() })
      .where(and(eq(chapters.classCode, classCode), eq(chapters.chapterId, chapterId)));
    return saved;
  });
}

// ---------------------------------------------------------------- approve

const isAccount = (actor?: Actor): actor is Actor => !!actor && (actor.via === "session" || actor.via === "token");

/**
 * Shared-token mode: approvedBy and an optional secondReviewer are typed names (the old behaviour).
 * Signed-in accounts: approvedBy is the signed-in person; a second reviewer signs off later with their own account
 * (POST .../second-review), so a typed secondReviewer is refused.
 */
export async function approve(classCode: string, chapterId: string, body: unknown, actor?: Actor): Promise<Draft> {
  const row = await getChapterRow(classCode, chapterId);
  if (row.status !== "in_review" && row.status !== "draft_ready") throw fail.conflict(`Only a draft in review can be approved, and this chapter is ${row.status}.`);
  const b = (body ?? {}) as { approvedBy?: unknown; secondReviewer?: unknown };
  if (isAccount(actor) && b.secondReviewer !== undefined && b.secondReviewer !== "") {
    throw fail.validation("The second reviewer signs off with their own account after you approve.", [{ path: "/secondReviewer", message: "is not accepted when signed in" }]);
  }
  const approvedBy = isAccount(actor) ? actor.name : typeof b.approvedBy === "string" ? b.approvedBy.trim() : "";
  if (!approvedBy) throw fail.validation("Say who is approving.", [{ path: "/approvedBy", message: "is required" }]);
  const second = typeof b.secondReviewer === "string" ? b.secondReviewer.trim() : "";
  if (b.secondReviewer !== undefined && typeof b.secondReviewer !== "string") throw fail.validation("secondReviewer must be text.", [{ path: "/secondReviewer", message: "must be text" }]);
  if (second && second.toLowerCase() === approvedBy.toLowerCase()) {
    throw fail.validation("The second reviewer must be a different person.", [{ path: "/secondReviewer", message: "must differ from approvedBy" }]);
  }
  const current = await readDraft(classCode, chapterId);
  const blockers = approvalBlockers(current);
  if (blockers.length) throw fail.validation("Fix or resolve the flagged items before approving.", blockers);

  return db.transaction(async (tx) => {
    const [fresh] = await tx
      .select()
      .from(chapters)
      .where(and(eq(chapters.classCode, classCode), eq(chapters.chapterId, chapterId)))
      .for("update");
    if (fresh.draftRevision !== current.revision) throw fail.conflict("The draft changed while approving. Reload and try again.");
    const revision = fresh.draftRevision + 1;
    const approved: Draft = {
      ...markVerified(current),
      revision,
      review: { status: "approved", approvedBy, approvedAt: new Date().toISOString(), ...(second ? { secondReviewer: second } : {}) },
    };
    await tx.insert(drafts).values({ classCode, chapterId, revision, body: approved as unknown as Record<string, unknown> });
    await tx
      .update(chapters)
      .set({ status: "approved", draftRevision: revision, approval: isAccount(actor) ? { revision, approvedByUserId: actor.userId } : null, updatedAt: new Date() })
      .where(and(eq(chapters.classCode, classCode), eq(chapters.chapterId, chapterId)));
    return approved;
  });
}

/** A second, different account signs off an approved draft before it is built. */
export async function secondReview(classCode: string, chapterId: string, actor: Actor): Promise<Draft> {
  if (!isAccount(actor)) throw new ApiError(403, "forbidden", "Sign in with your own account to sign off as the second reviewer.");
  const row = await getChapterRow(classCode, chapterId);
  if (row.status !== "approved") throw fail.conflict(`Only an approved chapter can get a second review, and this chapter is ${row.status}.`);
  const current = await readDraft(classCode, chapterId);
  if (current.review.status !== "approved") throw fail.conflict("The draft is not approved.");
  if (current.review.secondReviewer) throw fail.conflict(`${current.review.secondReviewer} already signed off this draft.`);
  const approver = row.approval?.approvedByUserId;
  if (approver === actor.userId || (!approver && current.review.approvedBy?.toLowerCase() === actor.name.toLowerCase())) {
    throw fail.validation("The second reviewer must be a different person from the approver.", [{ path: "/secondReviewer", message: "must differ from approvedBy" }]);
  }
  return db.transaction(async (tx) => {
    const [fresh] = await tx.select().from(chapters).where(and(eq(chapters.classCode, classCode), eq(chapters.chapterId, chapterId))).for("update");
    if (fresh.draftRevision !== current.revision || fresh.status !== "approved") throw fail.conflict("The chapter changed while signing off. Reload and try again.");
    const revision = fresh.draftRevision + 1;
    const signed: Draft = { ...current, revision, review: { ...current.review, secondReviewer: actor.name } };
    await tx.insert(drafts).values({ classCode, chapterId, revision, body: signed as unknown as Record<string, unknown> });
    await tx
      .update(chapters)
      .set({ draftRevision: revision, approval: { revision, approvedByUserId: approver ?? "local", secondReviewerUserId: actor.userId }, updatedAt: new Date() })
      .where(and(eq(chapters.classCode, classCode), eq(chapters.chapterId, chapterId)));
    return signed;
  });
}

export async function projectOf(classCode: string, chapterId: string): Promise<ChapterProject> {
  return toProject(await getChapterRow(classCode, chapterId));
}
