import crypto from "node:crypto";
import { promisify } from "node:util";
import { and, eq, gt, isNull } from "drizzle-orm";
import { db } from "@/db";
import { audit, classMembers, sessions, users, type ClassRole, type Role } from "@/db/schema";
import { env } from "@/lib/env";
import { ApiError, fail } from "@/lib/http-errors";
import type { FieldError } from "@/lib/schemas";

/**
 * Who is making a request. Everyone signs in with an email address and a password (studio and learner app alike).
 * - `session`: a signed-in person. The studio page holds an HttpOnly cookie; the learner app and scripts send the
 *   session token they got from POST /v1/auth/login as `Authorization: Bearer <token>`.
 * - `public`: routes that need no sign-in (learner events, health, sign-in itself).
 */
export type Actor = { userId: string; name: string; email: string; role: Role; via: "session" | "public"; mustChangePassword?: boolean; approved?: boolean };

export const PUBLIC_ACTOR: Actor = { userId: "public", name: "", email: "", role: "reviewer", via: "public" };

import { SESSION_COOKIE } from "./cookie";
export { SESSION_COOKIE };
/** Cookie-authenticated writes must carry this header. Browsers cannot add it cross-site without a CORS preflight we never allow. */
export const CLIENT_HEADER = "x-studio-client";

// ---------------------------------------------------------------- secrets

export const sha256 = (s: string) => crypto.createHash("sha256").update(s).digest("hex");
export const randomSecret = (bytes = 32) => crypto.randomBytes(bytes).toString("base64url");
export const newId = () => crypto.randomUUID();

// ---------------------------------------------------------------- passwords (scrypt, OWASP parameters)

const scrypt = promisify(crypto.scrypt) as (pw: string, salt: Buffer, len: number, opts: crypto.ScryptOptions) => Promise<Buffer>;
/** OWASP Password Storage Cheat Sheet: scrypt N=2^17, r=8, p=1. Tests lower N with SCRYPT_LOG_N; stored hashes keep their own N. */
const scryptParams = () => ({ N: 2 ** Math.min(20, Math.max(10, Number(process.env.SCRYPT_LOG_N) || 17)), r: 8, p: 1 });
const MAXMEM = 512 * 1024 * 1024;
/** True when a stored hash was made with cheaper parameters than today's: it is replaced at the next sign-in. */
export const needsRehash = (stored: string | null) => Number(stored?.split("$")[1] ?? 0) < scryptParams().N;
export const PASSWORD_MAX = 128;

export async function hashPassword(password: string): Promise<string> {
  const { N, r, p } = scryptParams();
  const salt = crypto.randomBytes(16);
  const key = await scrypt(password.normalize("NFKC"), salt, 32, { N, r, p, maxmem: MAXMEM });
  return `scrypt$${N}$${r}$${p}$${salt.toString("base64url")}$${key.toString("base64url")}`;
}

export async function verifyPassword(password: string, stored: string | null): Promise<boolean> {
  if (!stored) return false;
  const [kind, n, r, p, salt, key] = stored.split("$");
  if (kind !== "scrypt" || !salt || !key) return false;
  const want = Buffer.from(key, "base64url");
  const got = await scrypt(password.normalize("NFKC"), Buffer.from(salt, "base64url"), want.length, {
    N: Number(n), r: Number(r), p: Number(p), maxmem: MAXMEM,
  });
  return crypto.timingSafeEqual(got, want);
}

let dummy: Promise<string> | null = null;
/** A real hash of a random password, so a wrong email costs the same time as a wrong password. */
export const dummyHash = () => (dummy ??= hashPassword(randomSecret()));

/** The most common passwords in public breach lists (NIST SP 800-63B asks for a blocklist). */
const COMMON = new Set(`password password1 password12 password123 password1234 passw0rd p@ssw0rd p@ssword 12345678 123456789 1234567890
12345678910 87654321 11111111 00000000 88888888 99999999 qwertyuiop qwerty123 qwerty12 1q2w3e4r 1q2w3e4r5t 1qaz2wsx zaq12wsx
asdfghjkl asdf1234 abcd1234 abc12345 abcdefgh iloveyou iloveyou1 sunshine princess football baseball welcome welcome1
welcome123 letmein1 letmein123 trustno1 superman batman123 starwars computer internet whatever dragon123 monkey123 shadow123
master123 michael1 jennifer charlie1 freedom1 admin123 admin1234 administrator changeme changeme1 default1 secret123
student1 student123 teacher1 teacher123 school123 india123 india@123 bharat123 qazwsxedc 123qweasd 123123123 12341234
11223344 147258369 159753456 789456123 987654321 a1b2c3d4 zxcvbnm1 zxcvbnmm`.split(/\s+/));

/**
 * NIST SP 800-63B: length, a blocklist and no composition rules (no forced symbols or digits).
 * Returns field errors, empty when the password is fine.
 */
export function passwordProblems(password: unknown, email = "", path = "/password"): FieldError[] {
  if (typeof password !== "string" || !password) return [{ path, message: "is required" }];
  const p = password.normalize("NFKC");
  const min = env().passwordMin;
  const length = [...p].length;
  if (length < min) return [{ path, message: `must be at least ${min} characters` }];
  if (length > PASSWORD_MAX) return [{ path, message: `must be at most ${PASSWORD_MAX} characters` }];
  const lower = p.toLowerCase();
  if (COMMON.has(lower)) return [{ path, message: "is too common; choose something less easy to guess" }];
  const local = email.split("@")[0]?.toLowerCase() ?? "";
  if (email && (lower === email.toLowerCase() || (local.length >= 4 && lower.includes(local)))) return [{ path, message: "must not contain your email address" }];
  if (new Set(p).size < 4) return [{ path, message: "is too repetitive" }];
  return [];
}

// ---------------------------------------------------------------- email addresses and names

export const normalizeEmail = (email: string) => email.normalize("NFKC").trim().toLowerCase();
const EMAIL = /^[^\s@<>()[\],;:"]+@[^\s@<>()[\],;:"]+\.[^\s@<>()[\],;:"]{2,}$/;

export function emailProblems(email: unknown, path = "/email"): FieldError[] {
  if (typeof email !== "string" || !email.trim()) return [{ path, message: "is required" }];
  const e = normalizeEmail(email);
  if (e.length > 254 || !EMAIL.test(e)) return [{ path, message: "is not a valid email address" }];
  return [];
}

export function nameProblems(name: unknown, path = "/name"): FieldError[] {
  if (typeof name !== "string" || !name.trim()) return [{ path, message: "is required" }];
  const n = name.trim();
  if (n.length < 2 || n.length > 60) return [{ path, message: "must be 2 to 60 characters" }];
  return [];
}
export const cleanName = (name: string) => name.normalize("NFKC").trim().replace(/\s+/g, " ");

// ---------------------------------------------------------------- wrong-credential throttle (per address and per account)
// The address comes from X-Forwarded-For, which a client can forge when no proxy overwrites it, so wrong passwords are also
// counted per account (OWASP Authentication Cheat Sheet): guessing one account stays slow whatever address is claimed.

const LIMITS = { address: { max: 10, windowMs: 60_000 }, account: { max: 10, windowMs: 15 * 60_000 } };
const failedAuth = new Map<string, number[]>();
export const resetAuthThrottle = () => failedAuth.clear();

export function clientKey(req: Request): string {
  return (req.headers.get("x-forwarded-for") ?? "local").split(",")[0].trim() || "local";
}

function keysOf(req: Request, account?: string): { key: string; max: number; windowMs: number }[] {
  const keys = [{ key: `ip:${clientKey(req)}`, ...LIMITS.address }];
  if (account) keys.push({ key: `acct:${account}`, ...LIMITS.account });
  return keys;
}

/** Throws 429 while the address, or the account being signed in to, has too many recent failures. */
export function checkThrottle(req: Request, account?: string) {
  const now = Date.now();
  for (const { key, max, windowMs } of keysOf(req, account)) {
    const recent = (failedAuth.get(key) ?? []).filter((t) => now - t < windowMs);
    if (recent.length) failedAuth.set(key, recent);
    else failedAuth.delete(key);
    if (recent.length >= max) {
      const retry = Math.max(1, Math.ceil((windowMs - (now - recent[0])) / 1000));
      throw new ApiError(429, "quota_exhausted", "Too many attempts. Wait a while and try again.", { retryAfterSeconds: retry });
    }
  }
}
export function noteFailure(req: Request, account?: string) {
  for (const { key } of keysOf(req, account)) {
    const list = failedAuth.get(key) ?? [];
    list.push(Date.now());
    failedAuth.set(key, list);
  }
}
export const clearFailures = (req: Request, account?: string) => {
  for (const { key } of keysOf(req, account)) failedAuth.delete(key);
};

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

/** Creates a session and returns its secret. Only the SHA-256 of the secret is stored. */
export async function newSession(userId: string, kind: "web" | "app"): Promise<{ token: string; expiresAt: Date; maxAgeSeconds: number }> {
  const token = randomSecret();
  const maxAgeSeconds = kind === "web" ? env().sessionHours * 3600 : env().appSessionDays * 86_400;
  const expiresAt = new Date(Date.now() + maxAgeSeconds * 1000);
  await db.insert(sessions).values({ idHash: sha256(token), userId, expiresAt });
  return { token, expiresAt, maxAgeSeconds };
}

export const sessionCookie = (token: string, maxAgeSeconds: number) => `${SESSION_COOKIE}=${token}; ${cookieAttrs(maxAgeSeconds)}`;

const bearerOf = (req: Request) => {
  const header = req.headers.get("authorization") ?? "";
  return header.startsWith("Bearer ") ? header.slice(7).trim() : "";
};

/** The session secret of this request: the bearer token, else the cookie. */
export const sessionSecretOf = (req: Request) => bearerOf(req) || readCookie(req, SESSION_COOKIE) || "";

/** Ends the caller's session and returns a Set-Cookie value that clears the cookie. */
export async function endSession(req: Request): Promise<string> {
  const secret = sessionSecretOf(req);
  if (secret) await db.delete(sessions).where(eq(sessions.idHash, sha256(secret)));
  return `${SESSION_COOKIE}=; ${cookieAttrs(0)}`;
}

/** Resolves the caller or throws 401. Wrong bearer tokens count towards the throttle. */
export async function authenticate(req: Request): Promise<Actor> {
  checkThrottle(req);
  const bearer = bearerOf(req);
  const secret = bearer || readCookie(req, SESSION_COOKIE);
  if (secret) {
    const [row] = await db
      .select({ id: users.id, name: users.name, email: users.email, role: users.role, mustChangePassword: users.mustChangePassword, approved: users.approved })
      .from(sessions)
      .innerJoin(users, eq(users.id, sessions.userId))
      .where(and(eq(sessions.idHash, sha256(secret)), gt(sessions.expiresAt, new Date()), isNull(users.disabledAt)));
    if (row) {
      if (!bearer && !["GET", "HEAD", "OPTIONS"].includes(req.method) && req.headers.get(CLIENT_HEADER) !== "web") {
        throw new ApiError(403, "forbidden", "Requests from the studio page must send the X-Studio-Client header.");
      }
      if (bearer) clearFailures(req);
      return { userId: row.id, name: row.name, email: row.email, role: row.role, via: "session", mustChangePassword: row.mustChangePassword, approved: row.approved };
    }
    if (bearer) noteFailure(req);
  }
  throw new ApiError(401, "unauthorized", "Sign in to continue.");
}

// ---------------------------------------------------------------- permissions

export async function membershipOf(actor: Actor, classCode: string): Promise<ClassRole | null> {
  const [m] = await db.select().from(classMembers).where(and(eq(classMembers.classCode, classCode), eq(classMembers.userId, actor.userId)));
  return m?.role ?? null;
}

export type Need = "member" | "teacher";

/**
 * Admins may do everything. Otherwise the person must be a staff member of the class; "teacher" members may change it,
 * "reviewer" members may read it. Students and non-members get 404 so class codes are not confirmed.
 */
export async function requireClassRole(actor: Actor, classCode: string, need: Need): Promise<void> {
  if (actor.role === "admin") return;
  const role = await membershipOf(actor, classCode);
  if (!role || role === "student") throw fail.notFound(`There is no class with code ${classCode}.`);
  if (need === "teacher" && role !== "teacher") throw new ApiError(403, "forbidden", "Reviewers can read this class, but not change it.");
}

export function requireNotReviewer(actor: Actor) {
  if (actor.role === "reviewer") throw new ApiError(403, "forbidden", "Reviewers cannot create classes. Ask a teacher or the school admin.");
}

/** Someone who signed up themselves waits for the school admin before they can make or run classes. */
export function requireApproved(actor: Actor) {
  if (actor.approved === false) throw new ApiError(403, "forbidden", "Your school admin has not verified your account yet. You can create classes once they have.");
}

export function requireAdmin(actor: Actor) {
  if (actor.role !== "admin") throw new ApiError(403, "forbidden", "Only a school admin can do this.");
}

// ---------------------------------------------------------------- audit log

export type AuditAction =
  | "sign_in" | "sign_out" | "password_changed" | "password_reset_requested" | "password_reset" | "user_created" | "user_updated"
  | "member_added" | "member_removed"
  | "class_created" | "chapter_created" | "source_uploaded" | "draft_generated" | "draft_saved" | "chapter_restarted"
  | "approved" | "build_started" | "published" | "reply_sent" | "account_deleted" | "roster_exported"
  | "class_deleted" | "chapter_deleted" | "textbook_saved" | "textbook_deleted"
  | "lesson_approved" | "member_updated";

export async function record(actor: Pick<Actor, "userId" | "name">, action: AuditAction, scope: { classCode?: string; chapterId?: string } = {}, detail: Record<string, unknown> = {}) {
  await db.insert(audit).values({
    id: newId(), userId: actor.userId, userName: actor.name, action, classCode: scope.classCode ?? null, chapterId: scope.chapterId ?? null, detail,
  });
}
