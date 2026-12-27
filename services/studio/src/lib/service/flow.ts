import crypto from "node:crypto";
import { and, eq, inArray, sql } from "drizzle-orm";
import { db } from "@/db";
import { chapters, drafts, locks, type JobMirror } from "@/db/schema";
import { fail } from "@/lib/http";
import { log } from "@/lib/log";
import type { Actor } from "@/lib/auth/core";
import { errorsFor } from "@/lib/schemas";
import { createJob, getDraft, getJob, type PipelineJob } from "@/lib/clients/pipeline";
import { getClassRow } from "@/lib/service/classes";
import { activeLock, getChapterRow, refuseCopy, setChapter, toProject, upstreamToApi } from "@/lib/service/chapters";
import { latestDraft } from "@/lib/service/draft";
import { CHAPTER_LANGUAGES } from "@/lib/translations";
import type { ChapterProject, ChapterStatus, Draft } from "@/lib/types";

const sha256 = (s: string) => crypto.createHash("sha256").update(s).digest("hex");

function mirror(job: PipelineJob): JobMirror {
  return {
    jobId: job.jobId,
    kind: job.kind,
    status: job.status,
    stage: job.stage,
    percent: job.percent,
    ...(job.resumesAt ? { resumesAt: job.resumesAt } : {}),
  };
}

/** Locked glossary terms already used in the other chapters of this class (consistent terminology). */
export async function lockedTermsForClass(classCode: string, exceptChapterId: string) {
  const res = await db.execute(sql`
    select distinct on (chapter_id) body from studio_drafts
    where class_code = ${classCode} and chapter_id <> ${exceptChapterId}
    order by chapter_id, revision desc`);
  const seen = new Map<string, { en: string; localized: string }>();
  for (const r of res.rows as { body: Draft }[]) {
    for (const t of r.body.glossary?.terms ?? []) {
      if (t.status === "locked" && !seen.has(t.en.toLowerCase())) seen.set(t.en.toLowerCase(), { en: t.en, localized: t.localized });
    }
  }
  return [...seen.values()];
}

/** The languages the teacher ticked, besides the class language (English is always written). */
function chosenLanguages(raw: unknown, classLanguage: string): string[] {
  if (raw === undefined) return [];
  const offered = CHAPTER_LANGUAGES as readonly string[];
  if (!Array.isArray(raw) || !raw.every((c) => typeof c === "string" && offered.includes(c))) {
    throw fail.validation("languages is a list of the app's language codes.", [{ path: "/languages", message: `must be of ${offered.join(", ")}` }]);
  }
  return offered.filter((c) => c !== classLanguage && raw.includes(c));
}

export async function generateDraft(classCode: string, chapterId: string, body: unknown): Promise<ChapterProject> {
  const row = await getChapterRow(classCode, chapterId);
  refuseCopy(row);
  const cls = await getClassRow(classCode);
  const confirm = (body as { confirmRegenerate?: unknown } | null)?.confirmRegenerate === true;
  const status = row.status as ChapterStatus;
  const retryDraft = status === "failed" && row.job?.kind !== "build";
  const regenerate = (status === "draft_ready" || status === "in_review") && confirm;
  if (!(status === "sources_added" || retryDraft || regenerate)) {
    const hint = status === "draft_ready" || status === "in_review" ? " Regenerating replaces all edits and ids: send confirmRegenerate: true to confirm." : "";
    throw fail.conflict(`A draft cannot be generated while the chapter is ${status}.${hint}`);
  }
  const sourceId = row.sourceIds[row.sourceIds.length - 1];
  if (!sourceId) throw fail.conflict("Upload a source first.");
  const nonce = retryDraft || regenerate ? row.nonce + 1 : row.nonce;
  const languages = chosenLanguages((body as { languages?: unknown } | null)?.languages, cls.language);
  const idempotencyKey = sha256(`${classCode}|${chapterId}|${sourceId}|${nonce}${languages.length ? `|${languages.join()}` : ""}`).slice(0, 32);
  let job: PipelineJob;
  try {
    job = await createJob({
      kind: "draft",
      idempotencyKey,
      chapterId,
      sourceId,
      targetLanguage: cls.language,
      title: row.title.slice(0, 200),
      classCode,
      lockedTerms: await lockedTermsForClass(classCode, chapterId),
      ...(languages.length ? { languages } : {}),
    });
  } catch (e) {
    upstreamToApi(e);
  }
  return toProject(await setChapter(classCode, chapterId, { status: "drafting", job: mirror(job), error: null, nonce }));
}

const RESTARTABLE: ChapterStatus[] = ["draft_ready", "in_review", "approved", "built", "published"];

/**
 * Start a chapter again: back to the Sources step, keeping the uploaded files. The nonce moves on, so generating from the
 * same file is a new pipeline job and not the finished one again. A published version stays with learners.
 */
export async function restartChapter(classCode: string, chapterId: string, actor: Actor): Promise<ChapterProject> {
  const row = await getChapterRow(classCode, chapterId);
  refuseCopy(row);
  const status = row.status as ChapterStatus;
  if (!row.draftRevision || !RESTARTABLE.includes(status)) {
    throw fail.conflict(`Only a chapter with a finished draft can be restarted, and this chapter is ${status}.`);
  }
  const lock = await activeLock(classCode, chapterId);
  if (lock && !(actor.via === "session" && lock.userId === actor.userId)) {
    throw fail.locked(`${lock.userName ?? "Someone"} has this chapter open in the editor. Restart it after they close it.`, {
      holder: lock.holder, expiresAt: lock.expiresAt.toISOString(), ...(lock.userName ? { holderName: lock.userName } : {}),
    });
  }
  await db.delete(locks).where(and(eq(locks.classCode, classCode), eq(locks.chapterId, chapterId)));
  return toProject(await setChapter(classCode, chapterId, { status: "sources_added", job: null, error: null, approval: null, nonce: row.nonce + 1 }));
}

export async function buildPack(classCode: string, chapterId: string): Promise<ChapterProject> {
  const row = await getChapterRow(classCode, chapterId);
  const retry = row.status === "failed" && row.job?.kind === "build";
  if (row.status !== "approved" && !retry) throw fail.conflict(`A pack can only be built from an approved draft, and this chapter is ${row.status}.`);
  const draft = await latestDraft(classCode, chapterId);
  if (!draft || draft.review.status !== "approved") throw fail.conflict("The latest draft is not approved.");
  const version = (row.publishedVersion ?? 0) + 1;
  const nonce = retry ? row.nonce + 1 : row.nonce;
  const base = `${draft.draftId}|${draft.revision}|${version}`;
  let job: PipelineJob;
  try {
    job = await createJob({
      kind: "build",
      idempotencyKey: sha256(retry ? `${base}|${nonce}` : base),
      version,
      draft,
      license: row.license,
      options: { audio: true, audioLevels: ["simple", "standard"], embeddings: true },
    });
  } catch (e) {
    upstreamToApi(e);
  }
  return toProject(await setChapter(classCode, chapterId, { status: "building", job: mirror(job), error: null, nonce, buildVersion: version }));
}

/** Flow C/F: mirror the pipeline job into the chapter and act on success or failure. */
export async function syncChapter(classCode: string, chapterId: string): Promise<void> {
  const row = await getChapterRow(classCode, chapterId);
  const jobId = row.job?.jobId;
  if (!jobId || (row.status !== "drafting" && row.status !== "building")) return;
  let job: PipelineJob;
  try {
    job = await getJob(jobId);
  } catch {
    log("warn", "pipeline poll failed", undefined, { classCode, chapterId });
    return;
  }
  if (job.status === "succeeded" && job.kind === "draft") return storeDraft(row.status, classCode, chapterId, job);
  await db.transaction(async (tx) => {
    const [fresh] = await tx
      .select()
      .from(chapters)
      .where(and(eq(chapters.classCode, classCode), eq(chapters.chapterId, chapterId)))
      .for("update");
    if (!fresh || fresh.job?.jobId !== jobId || fresh.status !== row.status) return;
    const patch: Partial<typeof chapters.$inferInsert> = { job: mirror(job), updatedAt: new Date() };
    if (job.status === "succeeded") patch.status = "built";
    if (job.status === "failed" || job.status === "cancelled") {
      patch.status = "failed";
      patch.error = {
        title: job.error?.title ?? (job.status === "cancelled" ? "The job was cancelled" : "The job failed"),
        detail: job.error?.detail,
        code: job.error?.code,
      };
    }
    await tx.update(chapters).set(patch).where(and(eq(chapters.classCode, classCode), eq(chapters.chapterId, chapterId)));
  });
}

async function storeDraft(expected: string, classCode: string, chapterId: string, job: PipelineJob) {
  const draftId = job.result?.draftId;
  let raw: Record<string, unknown> | null = null;
  let problem = draftId ? "" : "The pipeline finished but did not name a draft.";
  if (draftId) {
    try {
      raw = await getDraft(draftId);
    } catch {
      return; // pipeline hiccup: try again on the next poll
    }
  }
  await db.transaction(async (tx) => {
    const [fresh] = await tx
      .select()
      .from(chapters)
      .where(and(eq(chapters.classCode, classCode), eq(chapters.chapterId, chapterId)))
      .for("update");
    if (!fresh || fresh.status !== expected || fresh.job?.jobId !== job.jobId) return;
    const revision = fresh.draftRevision + 1;
    const body = raw ? { ...raw, revision, flags: raw.flags ?? [], review: { status: "draft" } } : null;
    const errors = body ? errorsFor("draft.schema.json", body) : [];
    if (body && errors.length) problem = `The pipeline draft does not match the draft schema: ${errors[0].path} ${errors[0].message}`;
    if (!body || errors.length) {
      await tx
        .update(chapters)
        .set({ status: "failed", job: mirror(job), error: { title: "The draft could not be used", detail: problem, code: "schema_mismatch" }, updatedAt: new Date() })
        .where(and(eq(chapters.classCode, classCode), eq(chapters.chapterId, chapterId)));
      return;
    }
    await tx.insert(drafts).values({ classCode, chapterId, revision, body });
    await tx
      .update(chapters)
      .set({ status: "draft_ready", draftRevision: revision, aiRevision: revision, job: mirror(job), error: null, updatedAt: new Date() })
      .where(and(eq(chapters.classCode, classCode), eq(chapters.chapterId, chapterId)));
  });
}

/** One poll cycle over every chapter that is drafting or building. */
export async function pollAll(): Promise<number> {
  const rows = await db
    .select({ classCode: chapters.classCode, chapterId: chapters.chapterId })
    .from(chapters)
    .where(inArray(chapters.status, ["drafting", "building"]));
  await Promise.all(rows.map((r) => syncChapter(r.classCode, r.chapterId).catch(() => log("error", "sync failed", undefined, r))));
  return rows.length;
}
