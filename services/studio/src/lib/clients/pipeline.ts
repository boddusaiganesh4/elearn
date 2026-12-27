import { env } from "@/lib/env";
import { call, ensureOk } from "@/lib/upstream";
import type { Draft, LessonSpeaker, PageMode } from "@/lib/types";

export type PipelineJob = {
  jobId: string;
  kind: "draft" | "build";
  status: "queued" | "running" | "succeeded" | "failed" | "paused_quota" | "cancelled";
  stage: string;
  percent: number;
  resumesAt?: string;
  error?: { title?: string; detail?: string; code?: string };
  result?: { draftId?: string; artifactUrl?: string; clientBytes?: number };
};

export type PipelineSource = { sourceId: string; filename: string; pages: number; needsOcr: boolean; suspectedLegacyFont?: boolean };

const url = (p: string) => `${env().pipelineUrl}${p}`;
const jsonInit = (body: unknown): RequestInit => ({
  method: "POST",
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify(body),
});

export async function uploadSource(file: Blob, filename: string): Promise<PipelineSource> {
  const form = new FormData();
  form.append("file", file, filename);
  const res = await ensureOk(await call(url("/v1/sources"), { method: "POST", body: form, timeoutMs: 60_000 }));
  return res.json();
}

export type PipelineSourceInfo = PipelineSource & { kind: "pdf" | "png" | "jpg" | "txt"; bytes: number };

export async function getSourceInfo(sourceId: string): Promise<PipelineSourceInfo> {
  const res = await ensureOk(await call(url(`/v1/sources/${encodeURIComponent(sourceId)}`), { idempotent: true }));
  return res.json();
}

/** A picture of one page, as the pipeline drew it. */
export async function getSourcePage(sourceId: string, page: number): Promise<{ type: string; data: ArrayBuffer }> {
  const res = await ensureOk(await call(url(`/v1/sources/${encodeURIComponent(sourceId)}/pages/${page}`), { idempotent: true, timeoutMs: 30_000 }));
  return { type: res.headers.get("content-type") ?? "image/jpeg", data: await res.arrayBuffer() };
}

export async function getDraftFigure(draftId: string, figureId: string): Promise<{ type: string; data: ArrayBuffer }> {
  const res = await ensureOk(await call(url(`/v1/drafts/${encodeURIComponent(draftId)}/figures/${encodeURIComponent(figureId)}`), { idempotent: true, timeoutMs: 30_000 }));
  return { type: res.headers.get("content-type") ?? "image/png", data: await res.arrayBuffer() };
}

export async function getDraftPagePicture(draftId: string, page: number): Promise<{ type: string; data: ArrayBuffer }> {
  const res = await ensureOk(await call(url(`/v1/drafts/${encodeURIComponent(draftId)}/pages/${page}/picture`), { idempotent: true, timeoutMs: 30_000 }));
  return { type: res.headers.get("content-type") ?? "image/jpeg", data: await res.arrayBuffer() };
}

/** Make one page again as Explain, Short or Skip. Spends quota, so no retries; a page takes a few model calls. */
export async function rewritePage(draftId: string, page: number, body: { mode: PageMode; draft: Draft }): Promise<{ draft: Draft }> {
  const res = await ensureOk(await call(url(`/v1/drafts/${encodeURIComponent(draftId)}/pages/${page}/rewrite`), { ...jsonInit(body), timeoutMs: 180_000 }));
  return res.json();
}

/** Write the English a draft is missing. Spends quota, so no retries; a whole chapter takes a while. */
export async function makeEnglish(draftId: string, draft: Draft): Promise<{ draft: Draft; made: string[] }> {
  const res = await ensureOk(await call(url(`/v1/drafts/${encodeURIComponent(draftId)}/english`), { ...jsonInit({ draft }), timeoutMs: 300_000 }));
  return res.json();
}

/** Make what is missing or out of date in one more language. Spends quota, so no retries; a whole chapter takes a while. */
export async function makeTranslation(draftId: string, language: string, draft: Draft): Promise<{ draft: Draft; made: string[] }> {
  const res = await ensureOk(await call(url(`/v1/drafts/${encodeURIComponent(draftId)}/translations/${encodeURIComponent(language)}`), { ...jsonInit({ draft }), timeoutMs: 600_000 }));
  return res.json();
}

/** Plan a new audio lesson, or write one part of it. Spends quota, so no retries. */
export async function writeLesson(draftId: string, body: { draft: Draft; step: "plan" | "write"; topicId?: string }): Promise<{ draft: Draft }> {
  const res = await ensureOk(await call(url(`/v1/drafts/${encodeURIComponent(draftId)}/lesson`), { ...jsonInit(body), timeoutMs: 180_000 }));
  return res.json();
}

/** The recording of one lesson line. The pipeline keeps it, so asking twice costs nothing. */
export async function speakLine(body: { text: string; speaker: LessonSpeaker; take?: number; language?: string }): Promise<{ type: string; data: ArrayBuffer }> {
  const res = await ensureOk(await call(url("/v1/speech"), { ...jsonInit(body), timeoutMs: 60_000 }));
  return { type: res.headers.get("content-type") ?? "audio/ogg", data: await res.arrayBuffer() };
}

export async function getSourceLayout(sourceId: string, page: number): Promise<Record<string, unknown>> {
  const res = await ensureOk(await call(url(`/v1/sources/${encodeURIComponent(sourceId)}/pages/${page}/layout`), { idempotent: true, timeoutMs: 30_000 }));
  return res.json();
}

/** Job creation is idempotent on idempotencyKey, so it is safe to retry. */
export async function createJob(body: Record<string, unknown>): Promise<PipelineJob> {
  const res = await ensureOk(await call(url("/v1/jobs"), { ...jsonInit(body), idempotent: true, timeoutMs: 30_000 }));
  return res.json();
}

export async function getJob(jobId: string): Promise<PipelineJob> {
  const res = await ensureOk(await call(url(`/v1/jobs/${encodeURIComponent(jobId)}`), { idempotent: true }));
  return res.json();
}

export async function getDraft(draftId: string): Promise<Record<string, unknown>> {
  const res = await ensureOk(await call(url(`/v1/drafts/${encodeURIComponent(draftId)}`), { idempotent: true, timeoutMs: 30_000 }));
  return res.json();
}

/** Pack zip download uses the 120 s timeout from the architecture. */
export async function downloadArtifact(jobId: string): Promise<ArrayBuffer> {
  const res = await ensureOk(await call(url(`/v1/jobs/${encodeURIComponent(jobId)}/artifact`), { idempotent: true, timeoutMs: 120_000 }));
  return res.arrayBuffer();
}

export async function getQuota(): Promise<Record<string, unknown>> {
  const res = await ensureOk(await call(url("/v1/quota"), { idempotent: true }));
  return res.json();
}

export type BranchRequest = {
  language: string;
  title: string;
  paragraphs: { id: string; text: string }[];
  terms: { id: string; en: string; localized: string }[];
  branch: { id: string; depth: 1 | 2; label: string; paragraphIds: string[] };
  siblings: string[];
  takenIds: string[];
  instruction?: string;
};

export type SuggestReplyRequest = { language: string; title: string; paragraphs: { id: string; text: string }[]; question: string; paragraphIds: string[] };
export type SuggestNoteRequest = {
  language: string;
  title: string;
  paragraphs: { id: string; text: string }[];
  question: string;
  options: { id: string; text: string }[];
  correctOptionId: string;
  wrongOptionId: string;
};

/** Draft a reply to an escalated question (Insights v2). Spends quota, so no retries. */
export async function suggestReply(body: SuggestReplyRequest): Promise<{ answer: string; paragraphIds: string[] }> {
  const res = await ensureOk(await call(url("/v1/suggest/reply"), { ...jsonInit(body), timeoutMs: 60_000 }));
  return res.json();
}

/** Draft a misconception note for a popular wrong option (Insights v2). Spends quota, so no retries. */
export async function suggestNote(body: SuggestNoteRequest): Promise<{ note: string; paragraphIds: string[] }> {
  const res = await ensureOk(await call(url("/v1/suggest/note"), { ...jsonInit(body), timeoutMs: 60_000 }));
  return res.json();
}

/** Ask the model for a new version of one mind-map branch. Not idempotent (it spends quota), so no retries. */
export async function regenerateBranch(body: BranchRequest): Promise<{ nodes: Record<string, unknown>[] }> {
  const res = await ensureOk(await call(url("/v1/mindmap/branch"), { ...jsonInit(body), timeoutMs: 90_000 }));
  return res.json();
}
