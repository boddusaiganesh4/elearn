import crypto from "node:crypto";
import { env } from "@/lib/env";
import { log } from "@/lib/log";
import { observe, routeTemplate } from "@/lib/metrics";
import { ApiError, fail, TITLES, type ProblemCode } from "@/lib/http-errors";
import { authenticate, CLIENT_HEADER, PUBLIC_ACTOR, requireAdmin, requireClassRole, resetAuthThrottle, type Actor, type Need } from "@/lib/auth/core";

export { ApiError, fail, type ProblemCode } from "@/lib/http-errors";

function corsHeaders(req: Request, isPublic: boolean): Record<string, string> {
  const origin = req.headers.get("origin");
  const allowed = isPublic ? "*" : origin && env().corsOrigins.includes(origin) ? origin : null;
  if (!allowed) return {};
  return {
    "Access-Control-Allow-Origin": allowed,
    "Access-Control-Allow-Headers": `Authorization, Content-Type, If-Match, X-Lock-Holder, X-Request-Id, ${CLIENT_HEADER}`,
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

export { resetAuthThrottle };

export async function readJson(req: Request): Promise<unknown> {
  try {
    return await req.json();
  } catch {
    throw fail.validation("The request body must be valid JSON.");
  }
}

export type RouteCtx<P> = { params: P; requestId: string; actor: Actor };
type Handler<P> = (req: Request, ctx: RouteCtx<P>) => Promise<Response>;
/**
 * public: no sign-in (learner routes, health, sign-in itself).
 * need: for routes under /v1/classes/{classCode}, the class role required ("member" reads, "teacher" changes). Admins pass.
 * admin: only school admins.
 * students: students may call it too (their own account and class list). Every other route is for staff.
 */
type Options = { public?: boolean; need?: Need; admin?: boolean; students?: boolean };

/** Until a temporary password is replaced, only these work. */
const WHILE_PASSWORD_PENDING = new Set(["/v1/me", "/v1/me/password", "/v1/auth/logout"]);

/** Wraps a route: auth, request id, CORS, uniform application/problem+json errors, JSON-line logging. */
export function route<P = Record<string, never>>(handler: Handler<P>, options: Options = {}) {
  return async (req: Request, ctx?: { params: Promise<P> }): Promise<Response> => {
    const requestId = req.headers.get("x-request-id") ?? crypto.randomUUID();
    const started = Date.now();
    let res: Response;
    let routeParams: Record<string, unknown> = {};
    try {
      // Next passes a context even to routes without URL parameters; its params are then undefined.
      const params = ((ctx ? await ctx.params : undefined) ?? {}) as P;
      routeParams = params as Record<string, unknown>;
      let actor = PUBLIC_ACTOR;
      if (!options.public) {
        actor = await authenticate(req);
        if (actor.role === "student" && !options.students) throw new ApiError(403, "forbidden", "Students use the learner app. This part is for teachers.");
        if (actor.mustChangePassword && !WHILE_PASSWORD_PENDING.has(new URL(req.url).pathname)) {
          throw new ApiError(403, "forbidden", "Choose a new password first.", { passwordChangeRequired: true });
        }
        if (options.admin) requireAdmin(actor);
        const classCode = (params as { classCode?: unknown }).classCode;
        if (options.need && typeof classCode === "string") await requireClassRole(actor, classCode, options.need);
      }
      res = await handler(req, { params, requestId, actor });
    } catch (e) {
      if (e instanceof ApiError) {
        const { errors, retryAfterSeconds, ...rest } = e.extra;
        const headers: Record<string, string> = retryAfterSeconds !== undefined ? { "Retry-After": String(retryAfterSeconds) } : {};
        res = problemResponse(e.status, e.code, e.message, { errors, retryAfterSeconds, ...rest }, headers);
      } else {
        log("error", "unhandled error", requestId, { error: e instanceof Error ? e.name : "unknown", detail: e instanceof Error ? `${e.message} @ ${e.stack?.split("\n")[1]?.trim() ?? ""}` : undefined });
        res = problemResponse(500, "internal_error", "Unexpected error. Quote the request id when asking for help.");
      }
    }
    for (const [k, v] of Object.entries({ ...corsHeaders(req, !!options.public), "X-Request-Id": requestId })) res.headers.set(k, v);
    const url = new URL(req.url);
    observe(req.method, routeTemplate(url.pathname, routeParams), res.status, (Date.now() - started) / 1000);
    log("info", "request", requestId, { method: req.method, path: url.pathname, status: res.status, ms: Date.now() - started });
    return res;
  };
}

export function preflight(isPublic: boolean) {
  return async (req: Request) => new Response(null, { status: 204, headers: corsHeaders(req, isPublic) });
}
