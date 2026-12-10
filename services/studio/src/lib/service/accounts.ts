import fs from "node:fs";
import path from "node:path";
import { and, asc, count, desc, eq, gt, isNull, lt, ne } from "drizzle-orm";
import {
  generateAuthenticationOptions, generateRegistrationOptions, verifyAuthenticationResponse, verifyRegistrationResponse,
  type AuthenticationResponseJSON, type RegistrationResponseJSON,
} from "@simplewebauthn/server";
import { isoBase64URL, isoUint8Array } from "@simplewebauthn/server/helpers";
import { db } from "@/db";
import {
  apiTokens, audit, challenges, classes, classMembers, credentials, invites, sessions, users, type ClassRole, type Role,
} from "@/db/schema";
import { env } from "@/lib/env";
import { ApiError, fail } from "@/lib/http-errors";
import {
  checkThrottle, clearFailures, hashPassphrase, LOCAL_ACTOR, nameKey, nameProblems, newId, newInviteCode, normalizeInviteCode,
  noteFailure, passphraseProblems, randomSecret, readCookie, SESSION_COOKIE, sha256, verifyPassphrase, type Actor,
} from "@/lib/auth/core";
import { log } from "@/lib/log";

const ROLES: Role[] = ["admin", "teacher", "reviewer"];
const CLASS_ROLES: ClassRole[] = ["teacher", "reviewer"];
const CHALLENGE_MS = 5 * 60_000;

export type UserView = { id: string; name: string; role: Role; disabled: boolean; createdAt: string; hasPassphrase: boolean; passkeys: number };
export type MeView = {
  id: string; name: string; role: Role; via: Actor["via"]; hasPassphrase: boolean; passkeys: number;
  classes: { classCode: string; role: ClassRole }[];
};

// ---------------------------------------------------------------- reading people

async function passkeyCount(userId: string) {
  const [r] = await db.select({ n: count() }).from(credentials).where(eq(credentials.userId, userId));
  return Number(r?.n ?? 0);
}

async function userRow(id: string) {
  const [u] = await db.select().from(users).where(eq(users.id, id));
  if (!u) throw fail.notFound("There is no such person.");
  return u;
}

async function toUserView(u: typeof users.$inferSelect): Promise<UserView> {
  return {
    id: u.id, name: u.name, role: u.role, disabled: !!u.disabledAt, createdAt: u.createdAt.toISOString(),
    hasPassphrase: !!u.passphraseHash, passkeys: await passkeyCount(u.id),
  };
}

export async function me(actor: Actor): Promise<MeView> {
  if (actor.via === "shared") return { id: actor.userId, name: actor.name, role: actor.role, via: actor.via, hasPassphrase: false, passkeys: 0, classes: [] };
  const u = await userRow(actor.userId);
  const cls = await db.select({ classCode: classMembers.classCode, role: classMembers.role }).from(classMembers).where(eq(classMembers.userId, u.id));
  return { id: u.id, name: u.name, role: u.role, via: actor.via, hasPassphrase: !!u.passphraseHash, passkeys: await passkeyCount(u.id), classes: cls };
}

export const userCount = async () => Number((await db.select({ n: count() }).from(users))[0]?.n ?? 0);

export async function authConfig() {
  return { sharedToken: !env().production, production: env().production, needsFirstAdmin: env().production && (await userCount()) === 0 };
}

function asAccount(actor: Actor) {
  if (actor.via === "shared") throw new ApiError(409, "conflict", "The shared token is not an account. Sign in with your own account to change security settings.");
}

// ---------------------------------------------------------------- invites

export type InviteView = { id: string; role: Role; classCode?: string; classRole?: ClassRole; createdAt: string; expiresAt: string; used: boolean };
const toInviteView = (i: typeof invites.$inferSelect): InviteView => ({
  id: i.id, role: i.role, ...(i.classCode ? { classCode: i.classCode } : {}), ...(i.classRole ? { classRole: i.classRole } : {}),
  createdAt: i.createdAt.toISOString(), expiresAt: i.expiresAt.toISOString(), used: !!i.usedAt,
});

/**
 * Admins invite anyone with any role. A class teacher may invite teachers or reviewers to their own class only.
 * The code is shown once; only its hash is stored.
 */
export async function createInvite(actor: Actor, body: unknown): Promise<InviteView & { code: string }> {
  const b = (body ?? {}) as { role?: unknown; classCode?: unknown; classRole?: unknown; expiresInHours?: unknown };
  const classCode = typeof b.classCode === "string" && b.classCode ? b.classCode : null;
  const classRole = classCode ? (b.classRole ?? "teacher") : null;
  if (classRole !== null && !CLASS_ROLES.includes(classRole as ClassRole)) throw fail.validation("classRole must be teacher or reviewer.", [{ path: "/classRole", message: "must be teacher or reviewer" }]);
  let role = (b.role ?? classRole ?? "teacher") as Role;
  if (!ROLES.includes(role)) throw fail.validation("role must be admin, teacher or reviewer.", [{ path: "/role", message: "must be admin, teacher or reviewer" }]);
  const hours = b.expiresInHours === undefined ? 72 : Number(b.expiresInHours);
  if (!Number.isFinite(hours) || hours < 1 || hours > 24 * 14) throw fail.validation("expiresInHours must be 1 to 336.", [{ path: "/expiresInHours", message: "must be 1 to 336" }]);
  if (classCode) {
    const [c] = await db.select().from(classes).where(eq(classes.classCode, classCode));
    if (!c) throw fail.notFound(`There is no class with code ${classCode}.`);
  }
  if (actor.role !== "admin") {
    if (!classCode) throw new ApiError(403, "forbidden", "Only a school admin can invite people without a class.");
    const [m] = await db.select().from(classMembers).where(and(eq(classMembers.classCode, classCode), eq(classMembers.userId, actor.userId)));
    if (m?.role !== "teacher") throw fail.notFound(`There is no class with code ${classCode}.`);
    role = classRole as Role; // teachers cannot hand out admin
  }
  const code = newInviteCode();
  const [row] = await db.insert(invites).values({
    codeHash: sha256(code), id: newId(), role, classCode, classRole: classRole as ClassRole | null, createdBy: actor.userId,
    expiresAt: new Date(Date.now() + hours * 3_600_000),
  }).returning();
  return { ...toInviteView(row), code };
}

export async function listInvites(actor: Actor, classCode?: string): Promise<InviteView[]> {
  const rows = await db.select().from(invites).where(classCode ? eq(invites.classCode, classCode) : undefined).orderBy(desc(invites.createdAt));
  return rows.filter((r) => actor.role === "admin" || r.classCode === classCode).map(toInviteView);
}

export async function revokeInvite(actor: Actor, id: string) {
  const [row] = await db.select().from(invites).where(eq(invites.id, id));
  if (!row) throw fail.notFound("There is no such invite.");
  if (actor.role !== "admin") {
    const [m] = row.classCode ? await db.select().from(classMembers).where(and(eq(classMembers.classCode, row.classCode), eq(classMembers.userId, actor.userId))) : [];
    if (m?.role !== "teacher") throw fail.notFound("There is no such invite.");
  }
  await db.delete(invites).where(eq(invites.id, id));
  return row;
}

/** Turns an invite code into a new account, signed in. A passphrase is optional here: a passkey can be added next. */
export async function redeemInvite(req: Request, body: unknown): Promise<{ user: UserView; classCode?: string }> {
  checkThrottle(req);
  const b = (body ?? {}) as { code?: unknown; name?: unknown; passphrase?: unknown };
  const errors = [...nameProblems(b.name), ...(typeof b.code === "string" && b.code.trim() ? [] : [{ path: "/code", message: "is required" }])];
  const name = typeof b.name === "string" ? b.name.trim().replace(/\s+/g, " ") : "";
  if (b.passphrase !== undefined && b.passphrase !== "") errors.push(...passphraseProblems(b.passphrase, name));
  if (errors.length) throw fail.validation("Check the highlighted fields.", errors);
  const code = normalizeInviteCode(b.code as string);
  const [invite] = await db.select().from(invites).where(and(eq(invites.codeHash, sha256(code)), isNull(invites.usedAt), gt(invites.expiresAt, new Date())));
  if (!invite) {
    noteFailure(req);
    throw fail.validation("That invite code is wrong, used or expired. Ask for a new one.", [{ path: "/code", message: "is not valid" }]);
  }
  const [taken] = await db.select().from(users).where(eq(users.nameKey, nameKey(name)));
  if (taken) throw fail.validation("Someone already uses that name here. Add a surname or initial.", [{ path: "/name", message: "is taken" }]);
  const passphraseHash = typeof b.passphrase === "string" && b.passphrase ? await hashPassphrase(b.passphrase) : null;
  const id = newId();
  await db.transaction(async (tx) => {
    const claimed = await tx.update(invites).set({ usedBy: id, usedAt: new Date() }).where(and(eq(invites.codeHash, invite.codeHash), isNull(invites.usedAt))).returning();
    if (!claimed.length) throw fail.conflict("That invite was just used. Ask for a new one.");
    await tx.insert(users).values({ id, name, nameKey: nameKey(name), role: invite.role, passphraseHash });
    if (invite.classCode && invite.classRole) await tx.insert(classMembers).values({ classCode: invite.classCode, userId: id, role: invite.classRole });
  });
  clearFailures(req);
  return { user: await toUserView(await userRow(id)), ...(invite.classCode ? { classCode: invite.classCode } : {}) };
}

// ---------------------------------------------------------------- passphrase

export async function signInWithPassphrase(req: Request, body: unknown): Promise<UserView> {
  checkThrottle(req);
  const b = (body ?? {}) as { name?: unknown; passphrase?: unknown };
  if (typeof b.name !== "string" || typeof b.passphrase !== "string" || !b.name.trim() || !b.passphrase) {
    throw fail.validation("Enter your name and passphrase.", [{ path: "/name", message: "is required" }, { path: "/passphrase", message: "is required" }]);
  }
  const [u] = await db.select().from(users).where(and(eq(users.nameKey, nameKey(b.name)), isNull(users.disabledAt)));
  // Same work and the same answer whether or not the name exists.
  const ok = await verifyPassphrase(b.passphrase, u?.passphraseHash ?? "scrypt$32768$8$1$AAAAAAAAAAAAAAAAAAAAAA$AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA");
  if (!u || !ok) {
    noteFailure(req);
    throw new ApiError(401, "unauthorized", "That name and passphrase do not match.");
  }
  clearFailures(req);
  return toUserView(u);
}

export async function changePassphrase(actor: Actor, body: unknown, keepSessionOf?: Request) {
  asAccount(actor);
  const u = await userRow(actor.userId);
  const b = (body ?? {}) as { current?: unknown; passphrase?: unknown };
  if (u.passphraseHash && !(typeof b.current === "string" && (await verifyPassphrase(b.current, u.passphraseHash)))) {
    throw fail.validation("Your current passphrase is not right.", [{ path: "/current", message: "does not match" }]);
  }
  if (b.passphrase === null) {
    if ((await passkeyCount(u.id)) === 0) throw fail.conflict("Add a passkey before removing your passphrase, or you could not sign in.");
    await db.update(users).set({ passphraseHash: null }).where(eq(users.id, u.id));
    return;
  }
  const errors = passphraseProblems(b.passphrase, u.name);
  if (errors.length) throw fail.validation("Choose a longer passphrase.", errors);
  await db.update(users).set({ passphraseHash: await hashPassphrase(b.passphrase as string) }).where(eq(users.id, u.id));
  // Other sessions of this person end (a changed passphrase often means a lost or shared one); this one stays.
  const current = keepSessionOf ? readCookie(keepSessionOf, SESSION_COOKIE) : null;
  await db.delete(sessions).where(and(eq(sessions.userId, u.id), current ? ne(sessions.idHash, sha256(current)) : undefined));
}

// ---------------------------------------------------------------- passkeys (SimpleWebAuthn 14)

async function saveChallenge(challenge: string, purpose: "register" | "login", userId: string | null) {
  await db.delete(challenges).where(lt(challenges.expiresAt, new Date()));
  const id = newId();
  await db.insert(challenges).values({ id, challenge, purpose, userId, expiresAt: new Date(Date.now() + CHALLENGE_MS) });
  return id;
}

async function takeChallenge(id: unknown, purpose: "register" | "login", userId: string | null) {
  if (typeof id !== "string") throw fail.validation("challengeId is required.", [{ path: "/challengeId", message: "is required" }]);
  const [row] = await db.delete(challenges).where(eq(challenges.id, id)).returning();
  if (!row || row.purpose !== purpose || row.expiresAt < new Date() || (userId !== null && row.userId !== userId)) {
    throw fail.validation("This passkey request expired. Try again.", [{ path: "/challengeId", message: "is expired or unknown" }]);
  }
  return row.challenge;
}

export async function passkeyRegistrationOptions(actor: Actor) {
  asAccount(actor);
  const u = await userRow(actor.userId);
  const existing = await db.select().from(credentials).where(eq(credentials.userId, u.id));
  const options = await generateRegistrationOptions({
    rpName: env().rpName,
    rpID: env().rpId,
    userName: u.name,
    userDisplayName: u.name,
    userID: isoUint8Array.fromUTF8String(u.id),
    attestationType: "none",
    excludeCredentials: existing.map((c) => ({ id: c.id, transports: c.transports as never })),
    authenticatorSelection: { residentKey: "required", userVerification: "preferred" },
  });
  return { challengeId: await saveChallenge(options.challenge, "register", u.id), options };
}

export type PasskeyView = { id: string; label: string; createdAt: string; lastUsedAt?: string; backedUp: boolean };
const toPasskeyView = (c: typeof credentials.$inferSelect): PasskeyView => ({
  id: c.id, label: c.label, createdAt: c.createdAt.toISOString(), ...(c.lastUsedAt ? { lastUsedAt: c.lastUsedAt.toISOString() } : {}), backedUp: c.backedUp,
});

export async function registerPasskey(actor: Actor, body: unknown): Promise<PasskeyView> {
  asAccount(actor);
  const b = (body ?? {}) as { challengeId?: unknown; response?: unknown; label?: unknown };
  const expectedChallenge = await takeChallenge(b.challengeId, "register", actor.userId);
  let verification;
  try {
    verification = await verifyRegistrationResponse({
      response: b.response as RegistrationResponseJSON, expectedChallenge, expectedOrigin: env().origin, expectedRPID: env().rpId,
      requireUserVerification: false,
    });
  } catch (e) {
    log("info", "passkey registration refused", undefined, { reason: e instanceof Error ? e.message.slice(0, 120) : "unknown" });
    throw fail.validation("The passkey could not be verified. Try again.", [{ path: "/response", message: "did not verify" }]);
  }
  if (!verification.verified || !verification.registrationInfo) throw fail.validation("The passkey could not be verified. Try again.", [{ path: "/response", message: "did not verify" }]);
  const { credential, credentialBackedUp } = verification.registrationInfo;
  const label = typeof b.label === "string" && b.label.trim() ? b.label.trim().slice(0, 60) : "Passkey";
  const [row] = await db.insert(credentials).values({
    id: credential.id, userId: actor.userId, publicKey: isoBase64URL.fromBuffer(credential.publicKey), counter: credential.counter,
    transports: (credential.transports ?? []) as string[], label, backedUp: credentialBackedUp,
  }).returning();
  return toPasskeyView(row);
}

/** Discoverable credentials: the browser offers the person's passkeys, so no name is typed first. */
export async function passkeyLoginOptions() {
  const options = await generateAuthenticationOptions({ rpID: env().rpId, allowCredentials: [], userVerification: "preferred" });
  return { challengeId: await saveChallenge(options.challenge, "login", null), options };
}

export async function signInWithPasskey(req: Request, body: unknown): Promise<UserView> {
  checkThrottle(req);
  const b = (body ?? {}) as { challengeId?: unknown; response?: AuthenticationResponseJSON };
  const expectedChallenge = await takeChallenge(b.challengeId, "login", null);
  const credId = typeof b.response?.id === "string" ? b.response.id : "";
  const [cred] = credId ? await db.select().from(credentials).where(eq(credentials.id, credId)) : [];
  const refuse = () => {
    noteFailure(req);
    return new ApiError(401, "unauthorized", "This passkey is not registered here. Sign in another way and add it in Settings.");
  };
  if (!cred) throw refuse();
  let verification;
  try {
    verification = await verifyAuthenticationResponse({
      response: b.response as AuthenticationResponseJSON, expectedChallenge, expectedOrigin: env().origin, expectedRPID: env().rpId,
      credential: { id: cred.id, publicKey: isoBase64URL.toBuffer(cred.publicKey), counter: cred.counter, transports: cred.transports as never },
      requireUserVerification: false,
    });
  } catch {
    throw refuse();
  }
  if (!verification.verified) throw refuse();
  const [u] = await db.select().from(users).where(and(eq(users.id, cred.userId), isNull(users.disabledAt)));
  if (!u) throw refuse();
  await db.update(credentials).set({ counter: verification.authenticationInfo.newCounter, lastUsedAt: new Date() }).where(eq(credentials.id, cred.id));
  clearFailures(req);
  return toUserView(u);
}

export async function listPasskeys(actor: Actor): Promise<PasskeyView[]> {
  if (actor.via === "shared") return [];
  return (await db.select().from(credentials).where(eq(credentials.userId, actor.userId)).orderBy(asc(credentials.createdAt))).map(toPasskeyView);
}

export async function removePasskey(actor: Actor, id: string) {
  asAccount(actor);
  const u = await userRow(actor.userId);
  const [cred] = await db.select().from(credentials).where(and(eq(credentials.id, id), eq(credentials.userId, u.id)));
  if (!cred) throw fail.notFound("There is no such passkey.");
  if (!u.passphraseHash && (await passkeyCount(u.id)) <= 1) throw fail.conflict("This is your only way to sign in. Add a passphrase or another passkey first.");
  await db.delete(credentials).where(eq(credentials.id, id));
}

// ---------------------------------------------------------------- API tokens (for scripts)

export type TokenView = { id: string; label: string; createdAt: string; lastUsedAt?: string };
const toTokenView = (t: typeof apiTokens.$inferSelect): TokenView => ({
  id: t.id, label: t.label, createdAt: t.createdAt.toISOString(), ...(t.lastUsedAt ? { lastUsedAt: t.lastUsedAt.toISOString() } : {}),
});

export async function createToken(actor: Actor, body: unknown): Promise<TokenView & { token: string }> {
  asAccount(actor);
  const label = typeof (body as { label?: unknown })?.label === "string" ? ((body as { label: string }).label.trim().slice(0, 60) || "Script") : "Script";
  const token = `alp_${randomSecret()}`;
  const [row] = await db.insert(apiTokens).values({ tokenHash: sha256(token), id: newId(), userId: actor.userId, label }).returning();
  return { ...toTokenView(row), token };
}
export async function listTokens(actor: Actor): Promise<TokenView[]> {
  if (actor.via === "shared") return [];
  return (await db.select().from(apiTokens).where(eq(apiTokens.userId, actor.userId)).orderBy(desc(apiTokens.createdAt))).map(toTokenView);
}
export async function revokeToken(actor: Actor, id: string) {
  const gone = await db.delete(apiTokens).where(and(eq(apiTokens.id, id), eq(apiTokens.userId, actor.userId))).returning();
  if (!gone.length) throw fail.notFound("There is no such token.");
}

// ---------------------------------------------------------------- people (admin)

export async function listUsers(): Promise<UserView[]> {
  return Promise.all((await db.select().from(users).orderBy(asc(users.nameKey))).map(toUserView));
}

async function activeAdmins(exceptId?: string) {
  const [r] = await db.select({ n: count() }).from(users).where(and(eq(users.role, "admin"), isNull(users.disabledAt), exceptId ? ne(users.id, exceptId) : undefined));
  return Number(r?.n ?? 0);
}

export async function updateUser(actor: Actor, id: string, body: unknown): Promise<UserView> {
  const u = await userRow(id);
  const b = (body ?? {}) as { role?: unknown; disabled?: unknown };
  const set: Partial<typeof users.$inferInsert> = {};
  if (b.role !== undefined) {
    if (!ROLES.includes(b.role as Role)) throw fail.validation("role must be admin, teacher or reviewer.", [{ path: "/role", message: "must be admin, teacher or reviewer" }]);
    set.role = b.role as Role;
  }
  if (b.disabled !== undefined) {
    if (typeof b.disabled !== "boolean") throw fail.validation("disabled must be true or false.", [{ path: "/disabled", message: "must be a boolean" }]);
    if (b.disabled && id === actor.userId) throw fail.conflict("You cannot disable your own account.");
    set.disabledAt = b.disabled ? new Date() : null;
  }
  const losesAdmin = u.role === "admin" && ((set.role && set.role !== "admin") || set.disabledAt);
  if (losesAdmin && (await activeAdmins(u.id)) === 0 && env().production) throw fail.conflict("Keep at least one active admin.");
  if (Object.keys(set).length) await db.update(users).set(set).where(eq(users.id, id));
  if (set.disabledAt) {
    await db.delete(sessions).where(eq(sessions.userId, id));
    await db.delete(apiTokens).where(eq(apiTokens.userId, id));
  }
  return toUserView(await userRow(id));
}

// ---------------------------------------------------------------- class members

export type MemberView = { userId: string; name: string; role: ClassRole; disabled: boolean; addedAt: string };

export async function listMembers(classCode: string): Promise<MemberView[]> {
  const rows = await db
    .select({ userId: users.id, name: users.name, role: classMembers.role, disabledAt: users.disabledAt, addedAt: classMembers.addedAt })
    .from(classMembers)
    .innerJoin(users, eq(users.id, classMembers.userId))
    .where(eq(classMembers.classCode, classCode))
    .orderBy(asc(users.nameKey));
  return rows.map((r) => ({ userId: r.userId, name: r.name, role: r.role, disabled: !!r.disabledAt, addedAt: r.addedAt.toISOString() }));
}

/** Adds someone who already has an account, by name. New people join with an invite instead. */
export async function addMember(classCode: string, body: unknown): Promise<MemberView> {
  const b = (body ?? {}) as { name?: unknown; role?: unknown };
  const role = (b.role ?? "teacher") as ClassRole;
  if (!CLASS_ROLES.includes(role)) throw fail.validation("role must be teacher or reviewer.", [{ path: "/role", message: "must be teacher or reviewer" }]);
  if (typeof b.name !== "string" || !b.name.trim()) throw fail.validation("Enter the person's name.", [{ path: "/name", message: "is required" }]);
  const [u] = await db.select().from(users).where(eq(users.nameKey, nameKey(b.name)));
  if (!u) throw fail.validation("Nobody with that name has an account yet. Send them an invite instead.", [{ path: "/name", message: "has no account" }]);
  await db.insert(classMembers).values({ classCode, userId: u.id, role }).onConflictDoUpdate({ target: [classMembers.classCode, classMembers.userId], set: { role } });
  return (await listMembers(classCode)).find((m) => m.userId === u.id)!;
}

export async function removeMember(classCode: string, userId: string) {
  const members = await listMembers(classCode);
  const target = members.find((m) => m.userId === userId);
  if (!target) throw fail.notFound("That person is not a member of this class.");
  if (target.role === "teacher" && members.filter((m) => m.role === "teacher").length === 1) throw fail.conflict("A class needs at least one teacher.");
  await db.delete(classMembers).where(and(eq(classMembers.classCode, classCode), eq(classMembers.userId, userId)));
  return target;
}

// ---------------------------------------------------------------- audit log

export type AuditView = { at: string; userName: string; action: string; classCode?: string; chapterId?: string; detail: Record<string, unknown> };

export async function readAudit(opts: { classCode?: string; limit?: number }): Promise<AuditView[]> {
  const limit = Math.min(Math.max(Number(opts.limit) || 200, 1), 5000);
  const rows = await db.select().from(audit).where(opts.classCode ? eq(audit.classCode, opts.classCode) : undefined).orderBy(desc(audit.at)).limit(limit);
  return rows.map((r) => ({
    at: r.at.toISOString(), userName: r.userName, action: r.action,
    ...(r.classCode ? { classCode: r.classCode } : {}), ...(r.chapterId ? { chapterId: r.chapterId } : {}), detail: r.detail,
  }));
}

const csvCell = (v: unknown) => {
  const s = v === undefined || v === null ? "" : typeof v === "string" ? v : JSON.stringify(v);
  // Quote everything; a leading =, +, - or @ is prefixed so spreadsheets do not run it as a formula.
  return `"${(/^[=+\-@]/.test(s) ? `'${s}` : s).replace(/"/g, '""')}"`;
};
export function auditCsv(rows: AuditView[]): string {
  const head = ["at", "person", "action", "classCode", "chapterId", "detail"];
  return [head.join(","), ...rows.map((r) => [r.at, r.userName, r.action, r.classCode, r.chapterId, r.detail].map(csvCell).join(","))].join("\r\n") + "\r\n";
}

// ---------------------------------------------------------------- first admin (production)

/**
 * In production mode with no accounts yet, write a one-time admin invite to DATA_DIR/first-admin-invite.txt
 * (never to the log). The file is removed once the invite is used.
 */
export async function ensureFirstAdminInvite(): Promise<string | null> {
  if (!env().production) return null;
  const file = path.resolve(env().dataDir, "first-admin-invite.txt");
  if ((await userCount()) > 0) {
    fs.rmSync(file, { force: true });
    return null;
  }
  const open = await db.select().from(invites).where(and(eq(invites.role, "admin"), isNull(invites.usedAt), gt(invites.expiresAt, new Date()), eq(invites.createdBy, LOCAL_ACTOR.userId)));
  if (open.length && fs.existsSync(file)) return file;
  await db.delete(invites).where(and(eq(invites.createdBy, LOCAL_ACTOR.userId), isNull(invites.usedAt)));
  const code = newInviteCode();
  await db.insert(invites).values({ codeHash: sha256(code), id: newId(), role: "admin", createdBy: LOCAL_ACTOR.userId, expiresAt: new Date(Date.now() + 14 * 86_400_000) });
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, `First admin invite for eLearn Studio (valid 14 days, works once):\n${code}\n\nOpen the studio, choose "I have an invite", and enter it.\n`, { mode: 0o600 });
  log("info", "no accounts yet: first admin invite written to file", undefined, { file });
  return file;
}
