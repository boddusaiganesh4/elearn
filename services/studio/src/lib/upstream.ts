import { ApiError } from "@/lib/http";
import { env } from "@/lib/env";
import { log } from "@/lib/log";

/** Parsed problem from a neighbour service. */
export type UpstreamProblem = { status: number; code?: string; detail?: string; title?: string; retryAfterSeconds?: number };

export class UpstreamError extends Error {
  constructor(public problem: UpstreamProblem) {
    super(problem.detail ?? problem.title ?? `upstream ${problem.status}`);
  }
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/**
 * One HTTP call with the architecture's timeouts. Idempotent calls (GET, PUT) retry
 * up to 3 tries with 0.5 s, 1 s backoff plus jitter on network errors and 5xx.
 */
export async function call(
  url: string,
  init: RequestInit & { timeoutMs?: number; idempotent?: boolean } = {},
): Promise<Response> {
  const { timeoutMs = 10_000, idempotent = false, ...rest } = init;
  const tries = idempotent ? 3 : 1;
  let lastError: unknown;
  for (let attempt = 0; attempt < tries; attempt++) {
    try {
      const res = await fetch(url, { ...rest, signal: AbortSignal.timeout(timeoutMs) });
      if (res.status < 500 || attempt === tries - 1) return res;
    } catch (e) {
      lastError = e;
      if (attempt === tries - 1) break;
    }
    await sleep(500 * 2 ** attempt + Math.random() * 100);
  }
  log("warn", "upstream unreachable", undefined, { url: new URL(url).origin });
  throw new UpstreamError({ status: 503, code: "upstream_unavailable", detail: lastError instanceof Error ? lastError.message : "unreachable" });
}

export async function problemFrom(res: Response): Promise<UpstreamProblem> {
  try {
    const body = await res.json();
    return { status: res.status, code: body.code, detail: body.detail, title: body.title, ...(typeof body.retryAfterSeconds === "number" ? { retryAfterSeconds: body.retryAfterSeconds } : {}) };
  } catch {
    return { status: res.status };
  }
}

/** Throws UpstreamError for any non-2xx response. */
export async function ensureOk(res: Response): Promise<Response> {
  if (res.ok) return res;
  throw new UpstreamError(await problemFrom(res));
}

/** Map an unexpected upstream failure to our own 503 Problem. Specific mappings are done by callers. */
export function asUnavailable(e: unknown, who: string): never {
  if (e instanceof ApiError) throw e;
  const detail = e instanceof UpstreamError ? e.message : "unreachable";
  throw new ApiError(503, "upstream_unavailable", `The ${who} is not available right now (${detail}). Try again in a minute.`);
}

export const registryHeaders = () => ({ Authorization: `Bearer ${env().registryAdminToken}` });
