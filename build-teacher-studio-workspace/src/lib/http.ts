import crypto from "node:crypto";
import { env } from "@/lib/env";
import { log } from "@/lib/log";
import type { FieldError } from "@/lib/schemas";

export type ProblemCode =
  | "validation_failed"
  | "not_found"
  | "unauthorized"
  | "forbidden"
  | "conflict"
  | "locked"
  | "quota_exhausted"
  | "upstream_unavailable"
  | "unsupported_media"
  | "payload_too_large"
  | "hash_mismatch"
  | "schema_mismatch"
  | "internal_error";

const TITLES: Record<ProblemCode, string> = {
  validation_failed: "The request is not valid",
  not_found: "Not found",
  unauthorized: "Sign in again",
  forbidden: "Not allowed",
  conflict: "Conflict with the current state",
  locked: "Locked by another editor",
  quota_exhausted: "Too many requests",
  upstream_unavailable: "A required service is unavailable",
  unsupported_media: "Unsupported file type",
  payload_too_large: "Too large",
  hash_mismatch: "Hash mismatch",
  schema_mismatch: "Schema mismatch",
  internal_error: "Something went wrong",
};

export class ApiError extends Error {
  constructor(
    public status: number,
    public code: ProblemCode,
    detail: string,
    public extra: { errors?: FieldError[]; retryAfterSeconds?: number; [k: string]: unknown } = {},
  ) {
    super(detail);
  }
}

export const fail = {
  validation: (detail: string, errors?: FieldError[]) => new ApiError(422, "validation_failed", detail, { errors }),
  notFound: (detail: string) => new ApiError(404, "not_found", detail),
  conflict: (detail: string) => new ApiError(409, "conflict", detail),
  locked: (detail: string, extra: Record<string, unknown> = {}) => new ApiError(423, "locked", detail, extra),
  upstream: (detail: string) => new ApiError(503, "upstream_unavailable", detail),
};

function corsHeaders(req: Request, isPublic: boolean): Record<string, string> {
  const origin = req.headers.get("origin");
  const allowed = isPublic ? "*" : origin && env().corsOrigins.includes(origin) ? origin : null;
  if (!allowed) return {};
  return {
    "Access-Control-Allow-Origin": allowed,
    "Access-Control-Allow-Headers": "Authorization, Content-Type, If-Match, X-Lock-Holder, X-Request-Id",
    "Access-Control-Allow-Methods": "GET, POST, PUT, DELETE, OPTIONS",
    "Access-Control-Expose-Headers": "ETag, X-Request-Id, Retry-After",
    Vary: "Origin",
  };
}

export function problemResponse(status: number, code: ProblemCode, detail: string, extra: Record<string, unknown> = {}, headers: Record<string, string> = {}) {
  const body = {
    type: `urn:alp:problem:${code.replace(/_/g, "-")}`,
    title: TITLES[code],
    status,
    detail,
    code,
    ...extra,
  };
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/problem+json", ...headers },
  });
}

export function json(data: unknown, status = 200, headers: Record<string, string> = {}) {
  return new Response(JSON.stringify(data), { status, headers: { "Content-Type": "application/json", ...headers } });
}

export function noContent() {
  return new Response(null, { status: 204 });
}

function safeEqual(a: string, b: string): boolean {
  const ha = crypto.createHash("sha256").update(a).digest();
  const hb = crypto.createHash("sha256").update(b).digest();
  return crypto.timingSafeEqual(ha, hb);
}

export function checkTeacherAuth(req: Request) {
  const header = req.headers.get("authorization") ?? "";
  const token = header.startsWith("Bearer ") ? header.slice(7) : "";
  if (!token || !safeEqual(token, env().studioToken)) {
    throw new ApiError(401, "unauthorized", "Missing or wrong teacher token.");
  }
}

export async function readJson(req: Request): Promise<unknown> {
  try {
    return await req.json();
  } catch {
    throw fail.validation("The request body must be valid JSON.");
  }
}

type Handler<P> = (req: Request, ctx: { params: P; requestId: string }) => Promise<Response>;
type Options = { public?: boolean };

/** Wraps a route: auth, request id, CORS, uniform application/problem+json errors, JSON-line logging. */
export function route<P = Record<string, never>>(handler: Handler<P>, options: Options = {}) {
  return async (req: Request, ctx?: { params: Promise<P> }): Promise<Response> => {
    const requestId = req.headers.get("x-request-id") ?? crypto.randomUUID();
    const started = Date.now();
    let res: Response;
    try {
      if (!options.public) checkTeacherAuth(req);
      const params = (ctx ? await ctx.params : {}) as P;
      res = await handler(req, { params, requestId });
    } catch (e) {
      if (e instanceof ApiError) {
        const { errors, retryAfterSeconds, ...rest } = e.extra;
        const headers: Record<string, string> = retryAfterSeconds !== undefined ? { "Retry-After": String(retryAfterSeconds) } : {};
        res = problemResponse(e.status, e.code, e.message, { errors, retryAfterSeconds, ...rest }, headers);
      } else {
        log("error", "unhandled error", requestId, { error: e instanceof Error ? e.name : "unknown" });
        res = problemResponse(500, "internal_error", "Unexpected error. Quote the request id when asking for help.");
      }
    }
    for (const [k, v] of Object.entries({ ...corsHeaders(req, !!options.public), "X-Request-Id": requestId })) res.headers.set(k, v);
    const url = new URL(req.url);
    log("info", "request", requestId, { method: req.method, path: url.pathname, status: res.status, ms: Date.now() - started });
    return res;
  };
}

export function preflight(isPublic: boolean) {
  return async (req: Request) => new Response(null, { status: 204, headers: corsHeaders(req, isPublic) });
}
