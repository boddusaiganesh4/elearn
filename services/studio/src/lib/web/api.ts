import { clearToken, getToken } from "@/lib/web/session";
import type { ProblemBody } from "@/lib/types";

/** Thin fetch client. Clients branch on problem.code, never on text. */
export class ApiProblem extends Error {
  constructor(public problem: ProblemBody) {
    super(problem.detail ?? problem.title);
  }
  get code() {
    return this.problem.code;
  }
}

const base = () => process.env.NEXT_PUBLIC_STUDIO_API_URL ?? "";

export async function api<T>(path: string, init: RequestInit & { json?: unknown } = {}): Promise<{ data: T; headers: Headers }> {
  const { json, headers, ...rest } = init;
  const token = getToken();
  const res = await fetch(`${base()}${path}`, {
    credentials: "same-origin",
    ...rest,
    headers: {
      // Signed-in people use an HttpOnly session cookie; the shared token (local use only) travels as a bearer token.
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      "X-Studio-Client": "web",
      ...(json !== undefined ? { "Content-Type": "application/json" } : {}),
      ...(headers as Record<string, string> | undefined),
    },
    ...(json !== undefined ? { body: JSON.stringify(json) } : {}),
  });
  if (res.status === 204) return { data: undefined as T, headers: res.headers };
  const text = await res.text();
  const body = text ? JSON.parse(text) : null;
  if (!res.ok) {
    if (res.status === 401) {
      clearToken();
      // eslint-disable-next-line @next/next/no-location-assign-relative-destination -- outside React: hard redirect clears all state
      if (typeof window !== "undefined" && !window.location.pathname.startsWith("/login")) window.location.assign("/login");
    }
    throw new ApiProblem(body ?? { type: "about:blank", title: "Request failed", status: res.status });
  }
  return { data: body as T, headers: res.headers };
}

export const get = <T,>(path: string) => api<T>(path).then((r) => r.data);
export const post = <T,>(path: string, json?: unknown) => api<T>(path, { method: "POST", ...(json !== undefined ? { json } : {}) }).then((r) => r.data);
export const put = <T,>(path: string, json?: unknown) => api<T>(path, { method: "PUT", ...(json !== undefined ? { json } : {}) }).then((r) => r.data);
export const patch = <T,>(path: string, json?: unknown) => api<T>(path, { method: "PATCH", json }).then((r) => r.data);
export const del = (path: string) => api<void>(path, { method: "DELETE" }).then(() => undefined);

export const chapterPath = (classCode: string, chapterId: string) => `/v1/classes/${classCode}/chapters/${chapterId}`;

export function messageOf(e: unknown): string {
  if (e instanceof ApiProblem) {
    const first = e.problem.errors?.[0];
    return first ? `${e.message} (${first.path}: ${first.message})` : e.message;
  }
  return "Something went wrong. Check your connection and try again.";
}
