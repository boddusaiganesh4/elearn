import { env } from "@/lib/env";
import { call, ensureOk } from "@/lib/upstream";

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
