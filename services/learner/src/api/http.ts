import type { Problem } from "../lib/types";

export class ApiError extends Error {
  readonly status: number;
  readonly code: string;
  readonly retryAfterSeconds?: number;
  constructor(status: number, code: string, message: string, retryAfterSeconds?: number) {
    super(message);
    this.status = status;
    this.code = code;
    this.retryAfterSeconds = retryAfterSeconds;
  }
}

/** Network failure (offline, DNS, CORS, abort). Distinct from a server answer. */
export class NetworkError extends Error {}

export async function problemFrom(res: Response): Promise<ApiError> {
  let body: Partial<Problem> = {};
  try {
    body = (await res.json()) as Partial<Problem>;
  } catch {
    /* body may be empty */
  }
  return new ApiError(res.status, body.code ?? "internal_error", body.title ?? `HTTP ${res.status}`, body.retryAfterSeconds);
}

export async function request(url: string, init?: RequestInit & { timeoutMs?: number }): Promise<Response> {
  const { timeoutMs = 20000, ...rest } = init ?? {};
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    return await fetch(url, { ...rest, signal: rest.signal ?? ctrl.signal });
  } catch (e) {
    throw new NetworkError(e instanceof Error ? e.message : "network error");
  } finally {
    clearTimeout(timer);
  }
}

export async function getJsonOk<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await request(url, init);
  if (!res.ok) throw await problemFrom(res);
  return (await res.json()) as T;
}

export const sleep = (ms: number): Promise<void> => new Promise((r) => setTimeout(r, ms));

/** Asks a second time when the network failed for a moment. */
export async function onceMore<T>(ask: () => Promise<T>): Promise<T> {
  try {
    return await ask();
  } catch (e) {
    if (!(e instanceof NetworkError)) throw e;
    await sleep(800);
    return ask();
  }
}
