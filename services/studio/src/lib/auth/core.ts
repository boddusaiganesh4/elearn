import crypto from "node:crypto";
import { promisify } from "node:util";
import { and, eq, gt, isNull } from "drizzle-orm";
import { db } from "@/db";
import { apiTokens, audit, classMembers, sessions, users, type ClassRole, type Role } from "@/db/schema";
import { env } from "@/lib/env";
import { ApiError, fail } from "@/lib/http-errors";
import type { FieldError } from "@/lib/schemas";

/**
 * Who is making a request (plan 6.2).
 * - `shared`: the shared STUDIO_TOKEN, for single-teacher local use only. It acts as a built-in admin called "Local teacher"
 *   and is refused when STUDIO_MODE=production.
 * - `session`: a person signed in with a passkey, a passphrase or an invite code; the browser holds an HttpOnly cookie.
 * - `token`: a personal API token, for scripts.
 */
export type Actor = { userId: string; name: string; role: Role; via: "shared" | "session" | "token" | "public" };

export const LOCAL_ACTOR: Actor = { userId: "local", name: "Local teacher", role: "admin", via: "shared" };
export const PUBLIC_ACTOR: Actor = { userId: "public", name: "", role: "reviewer", via: "public" };

export const SESSION_COOKIE = "alp_studio_session";
/** Cookie-authenticated writes must carry this header. Browsers cannot add it cross-site without a CORS preflight we never allow. */
export const CLIENT_HEADER = "x-studio-client";

// ---------------------------------------------------------------- secrets

export const sha256 = (s: string) => crypto.createHash("sha256").update(s).digest("hex");
export const randomSecret = (bytes = 32) => crypto.randomBytes(bytes).toString("base64url");
export const newId = () => crypto.randomUUID();

export function safeEqual(a: string, b: string): boolean {
  const ha = crypto.createHash("sha256").update(a).digest();
  const hb = crypto.createHash("sha256").update(b).digest();
  return crypto.timingSafeEqual(ha, hb);
}

// Invite codes: 12 characters from an alphabet without 0/O and 1/I/L look-alikes, shown as XXXX-XXXX-XXXX (60 bits).
const INVITE_ALPHABET = "23456789ABCDEFGHJKMNPQRSTUVWXYZ";
export function newInviteCode(): string {
  const bytes = crypto.randomBytes(12);
  const chars = Array.from(bytes, (b) => INVITE_ALPHABET[b % INVITE_ALPHABET.length]).join("");
  return `${chars.slice(0, 4)}-${chars.slice(4, 8)}-${chars.slice(8)}`;
}
/** Accepts lower case, spaces and missing dashes; maps look-alikes to the letters we use. */
export function normalizeInviteCode(input: string): string {
  const raw = input.toUpperCase().replace(/[^A-Z0-9]/g, "").replace(/O/g, "0").replace(/[IL]/g, "1");
  return raw.length === 12 ? `${raw.slice(0, 4)}-${raw.slice(4, 8)}-${raw.slice(8)}` : raw;
}

// ---------------------------------------------------------------- passphrases (scrypt, no extra dependency)

const scrypt = promisify(crypto.scrypt) as (pw: string, salt: Buffer, len: number, opts: crypto.ScryptOptions) => Promise<Buffer>;
const SCRYPT = { N: 1 << 15, r: 8, p: 1, maxmem: 64 * 1024 * 1024 };
export const PASSPHRASE_MIN = 15;
export const PASSPHRASE_MAX = 256;

export async function hashPassphrase(passphrase: string): Promise<string> {
  const salt = crypto.randomBytes(16);
  const key = await scrypt(passphrase.normalize("NFKC"), salt, 32, SCRYPT);
  return `scrypt$${SCRYPT.N}$${SCRYPT.r}$${SCRYPT.p}$${salt.toString("base64url")}$${key.toString("base64url")}`;
}

export async function verifyPassphrase(passphrase: string, stored: string | null): Promise<boolean> {
  if (!stored) return false;
  const [kind, n, r, p, salt, key] = stored.split("$");
  if (kind !== "scrypt") return false;
  const want = Buffer.from(key, "base64url");
  const got = await scrypt(passphrase.normalize("NFKC"), Buffer.from(salt, "base64url"), want.length, {
    N: Number(n), r: Number(r), p: Number(p), maxmem: SCRYPT.maxmem,
  });
  return crypto.timingSafeEqual(got, want);
}

/** NIST SP 800-63B style: length, not the name, no composition rules. Returns field errors, empty when fine. */
export function passphraseProblems(passphrase: unknown, name: string, path = "/passphrase"): FieldError[] {
  if (typeof passphrase !== "string") return [{ path, message: "is required" }];
  const p = passphrase.normalize("NFKC");
  if ([...p].length < PASSPHRASE_MIN) return [{ path, message: `must be at least ${PASSPHRASE_MIN} characters; a few words work well` }];
  if ([...p].length > PASSPHRASE_MAX) return [{ path, message: `must be at most ${PASSPHRASE_MAX} characters` }];
  if (p.toLowerCase().includes(name.trim().toLowerCase()) && name.trim().length >= 3) return [{ path, message: "must not contain your name" }];
  if (new Set(p).size < 5) return [{ path, message: "is too repetitive" }];
  return [];
}

// ---------------------------------------------------------------- names

export const nameKey = (name: string) => name.normalize("NFKC").trim().replace(/\s+/g, " ").toLowerCase();

export function nameProblems(name: unknown, path = "/name"): FieldError[] {
  if (typeof name !== "string" || !name.trim()) return [{ path, message: "is required" }];
  const n = name.trim();
  if (n.length < 2 || n.length > 60) return [{ path, message: "must be 2 to 60 characters" }];
  if (nameKey(n) === nameKey(LOCAL_ACTOR.name)) return [{ path, message: "is reserved" }];
  return [];
}

// ---------------------------------------------------------------- wrong-credential throttle (per address)

const FAILED_AUTH_LIMIT = 10;
const FAILED_AUTH_WINDOW_MS = 60_000;
const failedAuth = new Map<string, number[]>();
export const resetAuthThrottle = () => failedAuth.clear();

export function clientKey(req: Request): string {
  return (req.headers.get("x-forwarded-for") ?? "local").split(",")[0].trim() || "local";
}

/** Throws 429 while an address has too many recent failures. */
export function checkThrottle(req: Request) {
  const now = Date.now();
  const recent = (failedAuth.get(clientKey(req)) ?? []).filter((t) => now - t < FAILED_AUTH_WINDOW_MS);
  failedAuth.set(clientKey(req), recent);
  if (recent.length >= FAILED_AUTH_LIMIT) {
    const retry = Math.max(1, Math.ceil((FAILED_AUTH_WINDOW_MS - (now - recent[0])) / 1000));
    throw new ApiError(429, "quota_exhausted", "Too many failed sign-in attempts. Wait a minute and try again.", { retryAfterSeconds: retry });
  }
}
export function noteFailure(req: Request) {
  const list = failedAuth.get(clientKey(req)) ?? [];
  list.push(Date.now());
  failedAuth.set(clientKey(req), list);
}
export const clearFailures = (req: Request) => failedAuth.delete(clientKey(req));

// ---------------------------------------------------------------- sessions

export function readCookie(req: Request, name: string): string | null {
  const header = req.headers.get("cookie");
  if (!header) return null;
  for (const part of header.split(";")) {
    const [k, ...v] = part.trim().split("=");
    if (k === name) return decodeURIComponent(v.join("="));
  }
  return null;
}

function cookieAttrs(maxAgeSeconds: number) {
  const secure = env().origin.startsWith("https://") ? "; Secure" : "";
  return `Path=/; HttpOnly; SameSite=Lax; Max-Age=${maxAgeSeconds}${secure}`;
}

/** Creates a session and returns the Set-Cookie header value. Only the hash of the session id is stored. */
export async function startSession(userId: string): Promise<string> {
  const id = randomSecret();
  const hours = env().sessionHours;
  await db.insert(sessions).values({ idHash: sha256(id), userId, expiresAt: new Date(Date.now() + hours * 3_600_000) });
  return `${SESSION_COOKIE}=${id}; ${cookieAttrs(hours * 3600)}`;
}

export async function endSession(req: Request): Promise<string> {
  const id = readCookie(req, SESSION_COOKIE);
  if (id) await db.delete(sessions).where(eq(sessions.idHash, sha256(id)));
  return `${SESSION_COOKIE}=; ${cookieAttrs(0)}`;
}

const actorOf = (u: { id: string; name: string; role: Role }, via: Actor["via"]): Actor => ({ userId: u.id, name: u.name, role: u.role, via });

/** Resolves the caller or throws 401. Wrong bearer tokens count towards the throttle. */
export async function authenticate(req: Request): Promise<Actor> {
  checkThrottle(req);
  const header = req.headers.get("authorization") ?? "";
  const bearer = header.startsWith("Bearer ") ? header.slice(7).trim() : "";
  if (bearer) {
    if (!env().production && safeEqual(bearer, env().studioToken)) {
      clearFailures(req);
      return LOCAL_ACTOR;
    }
    const [row] = await db
      .select({ id: users.id, name: users.name, role: users.role, tokenHash: apiTokens.tokenHash })
      .from(apiTokens)
      .innerJoin(users, eq(users.id, apiTokens.userId))
      .where(and(eq(apiTokens.tokenHash, sha256(bearer)), isNull(users.disabledAt)));
    if (row) {
      clearFailures(req);
      await db.update(apiTokens).set({ lastUsedAt: new Date() }).where(eq(apiTokens.tokenHash, row.tokenHash));
      return actorOf(row, "token");
    }
    noteFailure(req);
    throw new ApiError(401, "unauthorized", env().production ? "Wrong or revoked API token." : "Missing or wrong teacher token.");
  }
  const sid = readCookie(req, SESSION_COOKIE);
  if (sid) {
    const [row] = await db
      .select({ id: users.id, name: users.name, role: users.role })
      .from(sessions)
      .innerJoin(users, eq(users.id, sessions.userId))
      .where(and(eq(sessions.idHash, sha256(sid)), gt(sessions.expiresAt, new Date()), isNull(users.disabledAt)));
    if (row) {
      if (!["GET", "HEAD", "OPTIONS"].includes(req.method) && req.headers.get(CLIENT_HEADER) !== "web") {
        throw new ApiError(403, "forbidden", "Requests from the studio page must send the X-Studio-Client header.");
      }
      return actorOf(row, "session");
    }
  }
  throw new ApiError(401, "unauthorized", "Sign in to continue.");
}

// ---------------------------------------------------------------- permissions

export async function membershipOf(actor: Actor, classCode: string): Promise<ClassRole | null> {
  if (actor.via === "shared") return "teacher";
  const [m] = await db.select().from(classMembers).where(and(eq(classMembers.classCode, classCode), eq(classMembers.userId, actor.userId)));
  return m?.role ?? null;
}

export type Need = "member" | "teacher";

/**
 * Admins may do everything. Otherwise the person must be a member of the class; "teacher" members may change it,
 * "reviewer" members may read it and sign off a second review. Non-members get 404 so class codes are not confirmed.
 */
export async function requireClassRole(actor: Actor, classCode: string, need: Need): Promise<void> {
  if (actor.role === "admin") return;
  const role = await membershipOf(actor, classCode);
  if (!role) throw fail.notFound(`There is no class with code ${classCode}.`);
  if (need === "teacher" && role !== "teacher") throw new ApiError(403, "forbidden", "Reviewers can read this class and sign off reviews, but not change it.");
}

export function requireNotReviewer(actor: Actor) {
  if (actor.role === "reviewer") throw new ApiError(403, "forbidden", "Reviewers cannot create classes. Ask a teacher or the school admin.");
}

export function requireAdmin(actor: Actor) {
  if (actor.role !== "admin") throw new ApiError(403, "forbidden", "Only a school admin can do this.");
}

// ---------------------------------------------------------------- audit log

export type AuditAction =
  | "sign_in" | "sign_out" | "invite_created" | "invite_redeemed" | "invite_revoked" | "passkey_added" | "passkey_removed"
  | "passphrase_changed" | "token_created" | "token_revoked" | "user_updated" | "member_added" | "member_removed"
  | "class_created" | "chapter_created" | "source_uploaded" | "draft_generated" | "draft_saved"
  | "approved" | "second_review" | "build_started" | "published" | "reply_sent";

export async function record(actor: Actor, action: AuditAction, scope: { classCode?: string; chapterId?: string } = {}, detail: Record<string, unknown> = {}) {
  await db.insert(audit).values({
    id: newId(), userId: actor.userId, userName: actor.name, action, classCode: scope.classCode ?? null, chapterId: scope.chapterId ?? null, detail,
  });
}
