import { and, asc, count, desc, eq, gt, inArray, isNotNull, isNull, max, ne, notLike } from "drizzle-orm";
import { db } from "@/db";
import { audit, classes, classMembers, downloads, identities, inquiries, locks, passwordResets, sessions, users, type ClassRole, type Role, commonsSaves, commonsTerms } from "@/db/schema";
import { configured, PROVIDERS, type Provider } from "@/lib/auth/oauth";
import { env } from "@/lib/env";
import { ApiError, fail } from "@/lib/http-errors";
import {
  checkThrottle, cleanName, clearFailures, dummyHash, emailProblems, hashPassword, nameProblems, needsRehash, newId, normalizeEmail, noteFailure,
  passwordProblems, randomSecret, record, sessionSecretOf, sha256, verifyPassword, type Actor,
} from "@/lib/auth/core";
import { log } from "@/lib/log";
import { madeUpAddress, mailConfigured, sendMail } from "@/lib/mail";
import { approvedEmail, inviteEmail, passwordChangedEmail, resetEmail } from "@/lib/emails";
import type { FieldError } from "@/lib/schemas";
import type { AppHome } from "@/lib/types";

const ROLES: Role[] = ["admin", "teacher", "reviewer", "student"];
const STAFF_CLASS_ROLES: ClassRole[] = ["teacher", "reviewer"];
const CLASS_ROLES: ClassRole[] = [...STAFF_CLASS_ROLES, "student"];

/** Built-in first admin for local mode only. Production mode needs ADMIN_EMAIL and ADMIN_PASSWORD. */
export const LOCAL_ADMIN = { email: "admin@elearn.local", password: "elearn-admin" };

export type UserView = {
  id: string; name: string; email: string; role: Role; disabled: boolean; mustChangePassword: boolean; createdAt: string;
  /** False until the school admin verifies someone who signed up themselves. */
  approved: boolean; emailVerified: boolean; school?: string;
};
export type MeView = {
  id: string; name: string; email: string; role: Role; mustChangePassword: boolean;
  approved: boolean; hasPassword: boolean; providers: Provider[];
  classes: { classCode: string; role: ClassRole }[];
  /** Students only: what the learner app opens on. */
  home?: AppHome;
};
export type MyClassView = { classCode: string; name: string; language: string; role: ClassRole };

const toUserView = (u: typeof users.$inferSelect): UserView => ({
  id: u.id, name: u.name, email: u.email, role: u.role, disabled: !!u.disabledAt, mustChangePassword: u.mustChangePassword,
  createdAt: u.createdAt.toISOString(), approved: u.approved, emailVerified: u.emailVerified, ...(u.school ? { school: u.school } : {}),
});

async function userRow(id: string) {
  const [u] = await db.select().from(users).where(eq(users.id, id));
  if (!u) throw fail.notFound("There is no such person.");
  return u;
}

const userByEmail = async (email: string) => (await db.select().from(users).where(eq(users.email, normalizeEmail(email))))[0];

function check(errors: FieldError[], detail = "Check the highlighted fields.") {
  if (errors.length) throw fail.validation(detail, errors);
}

/** A temporary password: 12 characters without look-alikes, shown once to the admin or teacher who made it. */
export function temporaryPassword(): string {
  const alphabet = "abcdefghjkmnpqrstuvwxyz23456789";
  const bytes = Buffer.from(randomSecret(24), "base64url");
  const chars = Array.from(bytes.subarray(0, 12), (b) => alphabet[b % alphabet.length]).join("");
  return `${chars.slice(0, 4)}-${chars.slice(4, 8)}-${chars.slice(8, 12)}`;
}

// ---------------------------------------------------------------- reading people

export async function me(actor: Actor): Promise<MeView> {
  const u = await userRow(actor.userId);
  const cls = await db.select({ classCode: classMembers.classCode, role: classMembers.role }).from(classMembers).where(eq(classMembers.userId, u.id));
  const linked = await db.select({ provider: identities.provider }).from(identities).where(eq(identities.userId, u.id));
  return {
    id: u.id, name: u.name, email: u.email, role: u.role, mustChangePassword: u.mustChangePassword, classes: cls,
    approved: u.approved, hasPassword: !!u.passwordHash, providers: linked.map((i) => i.provider),
    ...(u.role === "student" ? { home: u.home } : {}),
  };
}

/** The classes a person belongs to, with their names: the learner app installs these after sign-in. */
export async function myClasses(actor: Actor): Promise<MyClassView[]> {
  const rows = await db
    .select({ classCode: classes.classCode, name: classes.name, language: classes.language, role: classMembers.role })
    .from(classMembers)
    .innerJoin(classes, eq(classes.classCode, classMembers.classCode))
    .where(eq(classMembers.userId, actor.userId))
    .orderBy(asc(classes.name));
  return rows;
}

export async function authConfig() {
  return {
    production: env().production, emailEnabled: mailConfigured() || !env().production, passwordMinLength: env().passwordMin,
    selfSignup: env().selfSignup, providers: Object.fromEntries(PROVIDERS.map((p) => [p, configured(p)])) as Record<Provider, boolean>,
  };
}

// ---------------------------------------------------------------- sign-in

/** Email and password. The same answer and similar time whether the email is unknown or the password is wrong. */
export async function login(req: Request, body: unknown): Promise<typeof users.$inferSelect> {
  const b = (body ?? {}) as { email?: unknown; password?: unknown };
  const account = typeof b.email === "string" && b.email.trim() ? normalizeEmail(b.email) : undefined;
  checkThrottle(req, account);
  if (typeof b.email !== "string" || typeof b.password !== "string" || !b.email.trim() || !b.password) {
    throw fail.validation("Enter your email address and password.", [
      ...(typeof b.email === "string" && b.email.trim() ? [] : [{ path: "/email", message: "is required" }]),
      ...(typeof b.password === "string" && b.password ? [] : [{ path: "/password", message: "is required" }]),
    ]);
  }
  const u = await userByEmail(b.email);
  const active = u && !u.disabledAt ? u : undefined;
  const ok = await verifyPassword(b.password, active?.passwordHash ?? (await dummyHash()));
  if (!active || !ok) {
    noteFailure(req, account);
    throw new ApiError(401, "unauthorized", "That email address and password do not match.");
  }
  clearFailures(req, account);
  // Hashes made with older, cheaper parameters are upgraded at sign-in.
  if (needsRehash(active.passwordHash)) await db.update(users).set({ passwordHash: await hashPassword(b.password) }).where(eq(users.id, active.id));
  return active;
}

// ---------------------------------------------------------------- forgot / reset password (OWASP Forgot Password Cheat Sheet)

const RESET_LIMIT = 5;
const RESET_WINDOW_MS = 15 * 60_000;
const resetRequests = new Map<string, number[]>();
export const resetResetLimits = () => resetRequests.clear();

export function underLimit(key: string, limit: number): boolean {
  const now = Date.now();
  const recent = (resetRequests.get(key) ?? []).filter((t) => now - t < RESET_WINDOW_MS);
  if (recent.length >= limit) {
    resetRequests.set(key, recent);
    return false;
  }
  recent.push(now);
  resetRequests.set(key, recent);
  return true;
}

export function resetLink(token: string, role: Role): string {
  return role === "student" ? `${env().learnerOrigin}/#/reset?token=${token}` : `${env().origin}/reset#token=${token}`;
}

const INVITE_DAYS = 7;
type Account = Pick<typeof users.$inferSelect, "id" | "name" | "email" | "role">;

/** A link that sets a password once, until `minutes` from now. */
async function newResetLink(u: Account, minutes: number): Promise<string> {
  const token = randomSecret(32);
  await db.insert(passwordResets).values({ tokenHash: sha256(token), userId: u.id, expiresAt: new Date(Date.now() + minutes * 60_000) });
  return resetLink(token, u.role);
}

export const signInLink = (role: Role) => (role === "student" ? `${env().learnerOrigin}/#/login` : `${env().origin}/login`);

/** Makes a single-use reset token for a person and emails them the link. Returns how the email went. */
export async function sendResetEmail(u: Account, reason: "forgot" | "admin") {
  const minutes = env().resetMinutes;
  return sendMail(resetEmail(u.email, { name: u.name, url: await newResetLink(u, minutes), minutes, reason }));
}

/** Account mail goes out after the answer does: a slow mail server must not hold the page. */
export function inBackground(what: string, send: () => Promise<unknown>): void {
  void send().catch((e) => log("error", `${what} email failed`, undefined, { error: e instanceof Error ? e.message : "unknown" }));
}

/** Welcomes someone whose account was made for them, with a link to choose their own password. True when it will be emailed. */
function invite(u: Account, className?: string): boolean {
  const real = mailConfigured() && !madeUpAddress(u.email);
  // Without mail settings, local mode still prints it on the console, so the flow can be tried.
  if (real || !env().production) {
    inBackground("welcome", async () => sendMail(inviteEmail(u.email, {
      name: u.name, url: await newResetLink(u, INVITE_DAYS * 24 * 60), days: INVITE_DAYS, audience: u.role === "student" ? "student" : "staff", className,
    })));
  }
  return real;
}

function tellApproved(u: Account) {
  if ((mailConfigured() && !madeUpAddress(u.email)) || !env().production) {
    inBackground("account approved", async () => sendMail(approvedEmail(u.email, { name: u.name, url: signInLink(u.role), role: u.role })));
  }
}

const tellPasswordChanged = (u: Account, byAdmin = false) =>
  inBackground("password changed", async () => sendMail(passwordChangedEmail(u.email, { name: u.name, url: signInLink(u.role), byAdmin })));

/**
 * Always answers the same way: the caller never learns whether the email has an account. The email is sent in the
 * background so the response time does not tell either. Limited per address and per email.
 */
export async function requestPasswordReset(req: Request, body: unknown): Promise<void> {
  const b = (body ?? {}) as { email?: unknown };
  check(emailProblems(b.email), "Enter your email address.");
  const email = normalizeEmail(b.email as string);
  if (!underLimit(`ip:${req.headers.get("x-forwarded-for")?.split(",")[0].trim() || "local"}`, RESET_LIMIT * 2)) {
    throw new ApiError(429, "quota_exhausted", "Too many reset requests. Wait a few minutes and try again.", { retryAfterSeconds: 900 });
  }
  if (!underLimit(`email:${email}`, RESET_LIMIT)) return; // silently: do not reveal anything about the address
  const u = await userByEmail(email);
  if (!u || u.disabledAt) return;
  void (async () => {
    await record({ userId: u.id, name: u.name }, "password_reset_requested");
    await sendResetEmail(u, "forgot");
  })().catch((e) => log("error", "password reset email failed", undefined, { error: e instanceof Error ? e.message : "unknown" }));
}

/** Sets a new password from a reset link. The token works once; every session of the person ends. */
export async function resetPassword(req: Request, body: unknown): Promise<typeof users.$inferSelect> {
  checkThrottle(req);
  const b = (body ?? {}) as { token?: unknown; password?: unknown };
  const invalid = () => {
    noteFailure(req);
    return fail.validation("This reset link is wrong, used or expired. Ask for a new one.", [{ path: "/token", message: "is not valid" }]);
  };
  if (typeof b.token !== "string" || !b.token) throw invalid();
  const [row] = await db.select().from(passwordResets)
    .where(and(eq(passwordResets.tokenHash, sha256(b.token)), isNull(passwordResets.usedAt), gt(passwordResets.expiresAt, new Date())));
  const u = row ? (await db.select().from(users).where(and(eq(users.id, row.userId), isNull(users.disabledAt))))[0] : undefined;
  if (!row || !u) throw invalid();
  check(passwordProblems(b.password, u.email), "Choose a different password.");
  const passwordHash = await hashPassword(b.password as string);
  await db.transaction(async (tx) => {
    const claimed = await tx.update(passwordResets).set({ usedAt: new Date() }).where(and(eq(passwordResets.tokenHash, row.tokenHash), isNull(passwordResets.usedAt))).returning();
    if (!claimed.length) throw fail.conflict("This reset link was just used. Ask for a new one.");
    await tx.update(users).set({ passwordHash, mustChangePassword: false, emailVerified: true }).where(eq(users.id, u.id)); // the link proves the address is theirs
    await tx.delete(passwordResets).where(and(eq(passwordResets.userId, u.id), isNull(passwordResets.usedAt)));
    await tx.delete(sessions).where(eq(sessions.userId, u.id));
  });
  clearFailures(req);
  // Choosing the first password from a welcome email is not a change worth a second email.
  if (u.passwordHash && !u.mustChangePassword) tellPasswordChanged(u);
  return u;
}

/** A signed-in person changes their password. Their other sessions end; this one stays. */
export async function changePassword(actor: Actor, body: unknown, req: Request) {
  const u = await userRow(actor.userId);
  const b = (body ?? {}) as { current?: unknown; password?: unknown };
  checkThrottle(req, u.email);
  if (!(typeof b.current === "string" && (await verifyPassword(b.current, u.passwordHash)))) {
    noteFailure(req, u.email);
    throw fail.validation("Your current password is not right.", [{ path: "/current", message: "does not match" }]);
  }
  check(passwordProblems(b.password, u.email), "Choose a different password.");
  if (b.password === b.current) throw fail.validation("Choose a password different from the current one.", [{ path: "/password", message: "is the same as the current password" }]);
  await db.update(users).set({ passwordHash: await hashPassword(b.password as string), mustChangePassword: false }).where(eq(users.id, u.id));
  const current = sessionSecretOf(req);
  await db.delete(sessions).where(and(eq(sessions.userId, u.id), current ? ne(sessions.idHash, sha256(current)) : undefined));
  await db.delete(passwordResets).where(eq(passwordResets.userId, u.id));
  tellPasswordChanged(u);
}

/**
 * A person deletes their own account. The password is asked again (or the typed email, for someone who only ever signed in
 * with Google or Microsoft). Everything that names them goes: the account, sessions, linked sign-ins, class memberships,
 * contact messages and their name on the activity log. What learners did in a class was never stored under an account:
 * answers and progress sit under a random device id, so they stay as anonymous history and no longer point to anyone.
 */
export const DELETED_NAME = "Deleted account";

export async function deleteAccount(actor: Actor, body: unknown, req: Request): Promise<void> {
  const u = await userRow(actor.userId);
  const b = (body ?? {}) as { password?: unknown; confirmEmail?: unknown };
  checkThrottle(req, u.email);
  const proved = u.passwordHash
    ? typeof b.password === "string" && (await verifyPassword(b.password, u.passwordHash))
    : typeof b.confirmEmail === "string" && normalizeEmail(b.confirmEmail) === u.email;
  if (!proved) {
    noteFailure(req, u.email);
    throw fail.validation(
      u.passwordHash ? "Your password is not right." : "Type your email address to confirm.",
      [{ path: u.passwordHash ? "/password" : "/confirmEmail", message: "does not match" }],
    );
  }
  if (u.role === "admin" && (await activeAdmins(u.id)) === 0) throw fail.conflict("You are the only admin. Make someone else an admin first.");
  const mine = await teacherOf(u.id);
  if (mine.alone) throw fail.conflict(`You are the only teacher of ${mine.alone}. Add another teacher first, or ask the school admin.`);
  await eraseAccount(u, mine.codes);
  clearFailures(req, u.email);
}

/**
 * An admin deletes someone else's account, with the same erasing as when people delete their own. The person's email address
 * must be given again, so that a slip of the hand on the wrong row deletes nobody. Admins delete their own in Settings.
 */
export async function removeAccount(actor: Actor, id: string, body: unknown): Promise<void> {
  if (id === actor.userId) throw fail.conflict("Delete your own account in Settings.");
  const [u] = await db.select().from(users).where(eq(users.id, id));
  if (!u) throw fail.notFound("That account no longer exists.");
  const given = (body as { confirmEmail?: unknown } | null)?.confirmEmail;
  if (typeof given !== "string" || normalizeEmail(given) !== u.email) {
    throw fail.validation("Type this person's email address to confirm.", [{ path: "/confirmEmail", message: "does not match" }]);
  }
  const theirs = await teacherOf(u.id);
  if (theirs.alone) throw fail.conflict(`${u.name} is the only teacher of ${theirs.alone}. Add another teacher to that class first.`);
  await eraseAccount(u, theirs.codes);
}

/** The classes a person teaches, and the name of one where they are the only teacher. */
async function teacherOf(userId: string): Promise<{ codes: string[]; alone?: string }> {
  const mine = await db.select({ classCode: classMembers.classCode }).from(classMembers).where(and(eq(classMembers.userId, userId), eq(classMembers.role, "teacher")));
  const codes = mine.map((m) => m.classCode);
  for (const classCode of codes) {
    const [others] = await db.select({ n: count() }).from(classMembers).where(and(eq(classMembers.classCode, classCode), eq(classMembers.role, "teacher"), ne(classMembers.userId, userId)));
    if (Number(others?.n ?? 0) === 0) {
      const [c] = await db.select({ name: classes.name }).from(classes).where(eq(classes.classCode, classCode));
      return { codes, alone: c?.name ?? classCode };
    }
  }
  return { codes };
}

/** Removes everything that names a person. `teaches`: the classes they teach, whose printed teacher name may be theirs. */
async function eraseAccount(u: typeof users.$inferSelect, teaches: string[]): Promise<void> {
  await db.transaction(async (tx) => {
    await tx.delete(sessions).where(eq(sessions.userId, u.id));
    await tx.delete(passwordResets).where(eq(passwordResets.userId, u.id));
    await tx.delete(identities).where(eq(identities.userId, u.id));
    await tx.delete(locks).where(eq(locks.userId, u.id));
    await tx.delete(inquiries).where(eq(inquiries.email, u.email));
    if (teaches.length) await tx.update(classes).set({ teacherName: null }).where(and(eq(classes.teacherName, u.name), inArray(classes.classCode, teaches)));
    await tx.delete(classMembers).where(eq(classMembers.userId, u.id));
    await tx.delete(downloads).where(eq(downloads.userId, u.id));
    await tx.update(audit).set({ userId: "deleted", userName: DELETED_NAME }).where(eq(audit.userId, u.id));
    // Terms they shared stay for the colleagues who use them, without their name.
    await tx.delete(commonsSaves).where(eq(commonsSaves.userId, u.id));
    await tx.update(commonsTerms).set({ userId: "deleted", userName: DELETED_NAME }).where(eq(commonsTerms.userId, u.id));
    await tx.delete(users).where(eq(users.id, u.id));
    await tx.insert(audit).values({ id: newId(), userId: "deleted", userName: DELETED_NAME, action: "account_deleted", detail: { role: u.role } });
  });
}

// ---------------------------------------------------------------- people (admin page)

export type UserListItem = UserView & { lastSignInAt?: string; classes: { classCode: string; role: ClassRole }[] };

/** Everyone, with their classes and when they last signed in (from the activity log), for the admin page. */
export async function listUsers(): Promise<UserListItem[]> {
  const rows = await db.select().from(users).orderBy(asc(users.name));
  const signIns = await db.select({ userId: audit.userId, at: max(audit.at) }).from(audit).where(eq(audit.action, "sign_in")).groupBy(audit.userId);
  const last = new Map(signIns.map((r) => [r.userId, r.at]));
  const memberships = await db.select({ userId: classMembers.userId, classCode: classMembers.classCode, role: classMembers.role }).from(classMembers);
  const byUser = new Map<string, { classCode: string; role: ClassRole }[]>();
  for (const m of memberships) byUser.set(m.userId, [...(byUser.get(m.userId) ?? []), { classCode: m.classCode, role: m.role }]);
  return rows.map((u) => {
    const at = last.get(u.id);
    return { ...toUserView(u), ...(at ? { lastSignInAt: new Date(at).toISOString() } : {}), classes: byUser.get(u.id) ?? [] };
  });
}

async function activeAdmins(exceptId?: string) {
  const [r] = await db.select({ n: count() }).from(users).where(and(eq(users.role, "admin"), isNull(users.disabledAt), exceptId ? ne(users.id, exceptId) : undefined));
  return Number(r?.n ?? 0);
}

async function insertUser(input: { email: string; name: string; role: Role; password?: string }) {
  const password = input.password || temporaryPassword();
  const [row] = await db.insert(users).values({
    id: newId(), email: normalizeEmail(input.email), name: cleanName(input.name), role: input.role,
    passwordHash: await hashPassword(password), mustChangePassword: true,
  }).returning();
  return { user: row, temporaryPassword: password };
}

/**
 * An admin makes an account. The password is either typed by the admin or generated; either way it is temporary:
 * the person must choose their own at first sign-in. Returned once, never stored in clear.
 */
export async function createUser(body: unknown): Promise<{ user: UserView; temporaryPassword: string; invited: boolean }> {
  const b = (body ?? {}) as { email?: unknown; name?: unknown; role?: unknown; password?: unknown };
  const role = (b.role ?? "teacher") as Role;
  const errors = [...emailProblems(b.email), ...nameProblems(b.name)];
  if (!ROLES.includes(role)) errors.push({ path: "/role", message: "must be admin, teacher, reviewer or student" });
  if (b.password !== undefined && b.password !== "") errors.push(...passwordProblems(b.password, typeof b.email === "string" ? b.email : ""));
  check(errors);
  if (await userByEmail(b.email as string)) throw fail.validation("Someone already has an account with that email address.", [{ path: "/email", message: "is taken" }]);
  const made = await insertUser({ email: b.email as string, name: b.name as string, role, password: typeof b.password === "string" ? b.password : undefined });
  return { user: toUserView(made.user), temporaryPassword: made.temporaryPassword, invited: invite(made.user) };
}

export async function updateUser(actor: Actor, id: string, body: unknown): Promise<UserView> {
  const u = await userRow(id);
  const b = (body ?? {}) as { role?: unknown; disabled?: unknown; name?: unknown; email?: unknown; approved?: unknown };
  const set: Partial<typeof users.$inferInsert> = {};
  const errors: FieldError[] = [];
  if (b.role !== undefined) {
    if (!ROLES.includes(b.role as Role)) errors.push({ path: "/role", message: "must be admin, teacher, reviewer or student" });
    else set.role = b.role as Role;
  }
  if (b.name !== undefined) {
    errors.push(...nameProblems(b.name));
    if (typeof b.name === "string") set.name = cleanName(b.name);
  }
  if (b.email !== undefined) {
    errors.push(...emailProblems(b.email));
    if (typeof b.email === "string" && !emailProblems(b.email).length) {
      const other = await userByEmail(b.email);
      if (other && other.id !== id) errors.push({ path: "/email", message: "is taken" });
      set.email = normalizeEmail(b.email);
    }
  }
  if (b.disabled !== undefined) {
    if (typeof b.disabled !== "boolean") errors.push({ path: "/disabled", message: "must be a boolean" });
    else {
      if (b.disabled && id === actor.userId) throw fail.conflict("You cannot disable your own account.");
      set.disabledAt = b.disabled ? new Date() : null;
    }
  }
  if (b.approved !== undefined) {
    if (b.approved !== true) errors.push({ path: "/approved", message: "can only be set to true; disable the account to refuse it" });
    else set.approved = true;
  }
  check(errors);
  const losesAdmin = u.role === "admin" && ((set.role && set.role !== "admin") || set.disabledAt);
  if (losesAdmin && (await activeAdmins(u.id)) === 0) throw fail.conflict("Keep at least one active admin.");
  if (Object.keys(set).length) await db.update(users).set(set).where(eq(users.id, id));
  // Links already sent to an old address must not open the account any more.
  if (set.email && set.email !== u.email) await db.delete(passwordResets).where(eq(passwordResets.userId, id));
  // A new role or a disabled account takes effect at once: sign the person out everywhere.
  if (set.disabledAt || (set.role && set.role !== u.role)) await db.delete(sessions).where(eq(sessions.userId, id));
  if (set.role === "student") await db.update(classMembers).set({ role: "student" }).where(eq(classMembers.userId, id));
  if (set.role && set.role !== "student" && u.role === "student") await db.delete(classMembers).where(and(eq(classMembers.userId, id), eq(classMembers.role, "student")));
  const now = await userRow(id);
  if (!u.approved && now.approved && !now.disabledAt) tellApproved(now);
  return toUserView(now);
}

/**
 * An admin helps someone who cannot sign in: "temporary" sets a new temporary password (shown once);
 * "email" sends a reset link. Both end the person's sessions only when the password actually changes.
 */
export async function adminPassword(id: string, body: unknown): Promise<{ temporaryPassword?: string; email?: string }> {
  const u = await userRow(id);
  const mode = (body as { mode?: unknown } | null)?.mode ?? "temporary";
  if (mode === "email") {
    const how = await sendResetEmail(u, "admin");
    if (how === "skipped" || how === "failed") throw fail.upstream("The email could not be sent. Check the mail settings, or set a temporary password instead.");
    return { email: how };
  }
  if (mode !== "temporary") throw fail.validation("mode must be temporary or email.", [{ path: "/mode", message: "must be temporary or email" }]);
  const password = temporaryPassword();
  await db.update(users).set({ passwordHash: await hashPassword(password), mustChangePassword: true }).where(eq(users.id, id));
  await db.delete(sessions).where(eq(sessions.userId, id));
  tellPasswordChanged(u, true);
  return { temporaryPassword: password };
}

// ---------------------------------------------------------------- class members

export type MemberView = { userId: string; name: string; email: string; role: ClassRole; disabled: boolean; addedAt: string; home?: AppHome };

/**
 * `withHome` adds what each student's app opens on. It says something about a child's health, so it is only for the class's
 * teachers and admins, never for reviewers, downloads, the activity log or the class index.
 */
export async function listMembers(classCode: string, withHome = false): Promise<MemberView[]> {
  const rows = await db
    .select({ userId: users.id, name: users.name, email: users.email, role: classMembers.role, disabledAt: users.disabledAt, addedAt: classMembers.addedAt, home: users.home })
    .from(classMembers)
    .innerJoin(users, eq(users.id, classMembers.userId))
    .where(eq(classMembers.classCode, classCode))
    .orderBy(asc(classMembers.role), asc(users.name));
  return rows.map((r) => ({ userId: r.userId, name: r.name, email: r.email, role: r.role, disabled: !!r.disabledAt, addedAt: r.addedAt.toISOString(),
    ...(withHome && r.role === "student" ? { home: r.home } : {}) }));
}

/**
 * Adds someone to a class by email address. A teacher may create a student account here (a temporary password is
 * returned once); staff accounts are made by an admin. A student account can only be a student of a class.
 */
export async function addMember(actor: Actor, classCode: string, body: unknown): Promise<{ member: MemberView; temporaryPassword?: string; invited?: boolean }> {
  const b = (body ?? {}) as { email?: unknown; role?: unknown; name?: unknown; password?: unknown; home?: unknown };
  const role = (b.role ?? "student") as ClassRole;
  const errors = emailProblems(b.email);
  if (b.home !== undefined) errors.push(...(role === "student" ? homeProblems(b.home) : [{ path: "/home", message: "is only for students" }]));
  if (!CLASS_ROLES.includes(role)) errors.push({ path: "/role", message: "must be teacher, reviewer or student" });
  check(errors);
  let u = await userByEmail(b.email as string);
  let temp: string | undefined;
  let invited: boolean | undefined;
  if (!u) {
    if (role !== "student" && actor.role !== "admin") {
      throw fail.validation("Nobody has an account with that email yet. Ask your school admin to create a staff account.", [{ path: "/email", message: "has no account" }]);
    }
    if (typeof b.name !== "string" || !b.name.trim()) {
      throw fail.validation("Nobody has an account with that email yet. Enter their name to create one.", [{ path: "/name", message: "is required for a new account" }]);
    }
    check([...nameProblems(b.name), ...(b.password ? passwordProblems(b.password, b.email as string) : [])]);
    const made = await insertUser({ email: b.email as string, name: b.name, role: role === "student" ? "student" : role, password: typeof b.password === "string" ? b.password : undefined });
    u = made.user;
    temp = made.temporaryPassword;
    await record(actor, "user_created", { classCode }, { email: u.email, role: u.role });
  }
  if (!u.approved) throw fail.validation("This person signed up themselves and the school admin has not verified them yet.", [{ path: "/email", message: "is waiting to be verified" }]);
  if (u.role === "student" && role !== "student") throw fail.validation("This is a student account. Add it as a student, or ask an admin to change its role.", [{ path: "/role", message: "must be student for a student account" }]);
  if (u.role !== "student" && role === "student") throw fail.validation("This is a staff account. Add it as a teacher or reviewer.", [{ path: "/role", message: "must be teacher or reviewer for a staff account" }]);
  await db.insert(classMembers).values({ classCode, userId: u.id, role }).onConflictDoUpdate({ target: [classMembers.classCode, classMembers.userId], set: { role } });
  if (b.home !== undefined) await db.update(users).set({ home: b.home as AppHome }).where(eq(users.id, u.id));
  const member = (await listMembers(classCode, true)).find((m) => m.userId === u.id)!;
  if (temp) {
    const [c] = await db.select({ name: classes.name, grade: classes.grade, section: classes.section }).from(classes).where(eq(classes.classCode, classCode));
    // A grade with a section is one class to a student, whichever subject they were added through.
    invited = invite(u, c?.section ? `Class ${c.grade} – ${c.section}` : c?.name);
  }
  return { member, ...(temp ? { temporaryPassword: temp, invited } : {}) };
}

const homeProblems = (home: unknown): FieldError[] => (home === "standard" || home === "voice" ? [] : [{ path: "/home", message: "must be standard or voice" }]);

/** Chooses what a student's app opens on. It is one setting for the account, so it holds in every class the student is in. */
export async function updateMember(classCode: string, userId: string, body: unknown): Promise<MemberView> {
  const home = (body as { home?: unknown } | null)?.home;
  check(homeProblems(home));
  const target = (await listMembers(classCode)).find((m) => m.userId === userId);
  if (!target || target.role !== "student") throw fail.notFound("That person is not a student of this class.");
  await db.update(users).set({ home: home as AppHome }).where(eq(users.id, userId));
  return { ...target, home: home as AppHome };
}

export async function removeMember(classCode: string, userId: string) {
  const members = await listMembers(classCode);
  const target = members.find((m) => m.userId === userId);
  if (!target) throw fail.notFound("That person is not a member of this class.");
  if (target.role === "teacher" && members.filter((m) => m.role === "teacher").length === 1) throw fail.conflict("A class needs at least one teacher.");
  await db.delete(classMembers).where(and(eq(classMembers.classCode, classCode), eq(classMembers.userId, userId)));
  await db.delete(downloads).where(and(eq(downloads.classCode, classCode), eq(downloads.userId, userId)));
  return target;
}

/** The class list as a spreadsheet, so a teacher can keep a record of who was in the class. Includes emails, so teachers only. */
export function membersCsv(rows: MemberView[]): string {
  const head = ["name", "email", "role", "added", "account"];
  return [head.join(","), ...rows.map((r) => [r.name, r.email, r.role, r.addedAt, r.disabled ? "disabled" : "active"].map(csvCell).join(","))].join("\r\n") + "\r\n";
}

// ---------------------------------------------------------------- audit log

export type AuditView = { at: string; userName: string; action: string; classCode?: string; chapterId?: string; detail: Record<string, unknown> };

const auditWhere = (classCode?: string) => (classCode ? eq(audit.classCode, classCode) : undefined);

/** Newest first. `offset` skips rows, for paging through a long log. */
export async function readAudit(opts: { classCode?: string; limit?: number; offset?: number }): Promise<AuditView[]> {
  const limit = Math.min(Math.max(Math.trunc(Number(opts.limit)) || 200, 1), 5000);
  const offset = Math.max(Math.trunc(Number(opts.offset)) || 0, 0);
  const rows = await db.select().from(audit).where(auditWhere(opts.classCode)).orderBy(desc(audit.at), desc(audit.id)).limit(limit).offset(offset);
  return rows.map((r) => ({
    at: r.at.toISOString(), userName: r.userName, action: r.action,
    ...(r.classCode ? { classCode: r.classCode } : {}), ...(r.chapterId ? { chapterId: r.chapterId } : {}), detail: r.detail,
  }));
}

export async function countAudit(classCode?: string): Promise<number> {
  const [row] = await db.select({ n: count() }).from(audit).where(auditWhere(classCode));
  return row.n;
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

// ---------------------------------------------------------------- first admin

/**
 * When there is no active admin, create one from ADMIN_EMAIL and ADMIN_PASSWORD. Local mode falls back to the
 * built-in admin@elearn.local / elearn-admin; production mode refuses that and weak passwords, and the admin must
 * choose a new password at first sign-in.
 */
/** Migration 0003 gave accounts without an email this suffix; an admin can correct it in the console. */
const PLACEHOLDER_EMAIL = "@change-me.invalid";

export async function ensureAdmin(): Promise<{ created: boolean; email?: string; problem?: string }> {
  // Admins carried over from the passkey version may have no password or only a placeholder email; they cannot sign in.
  const [usable] = await db.select({ n: count() }).from(users).where(and(
    eq(users.role, "admin"), isNull(users.disabledAt), isNotNull(users.passwordHash), notLike(users.email, `%${PLACEHOLDER_EMAIL}`),
  ));
  if (Number(usable?.n ?? 0) > 0) return { created: false };
  const production = env().production;
  const email = env().adminEmail || (production ? "" : LOCAL_ADMIN.email);
  const password = env().adminPassword || (production ? "" : LOCAL_ADMIN.password);
  let problem = "";
  if (!email || !password) problem = "Set ADMIN_EMAIL and ADMIN_PASSWORD to create the first admin.";
  else if (emailProblems(email).length) problem = "ADMIN_EMAIL is not a valid email address.";
  else if (production && password === LOCAL_ADMIN.password) problem = "ADMIN_PASSWORD must not be the local default in production.";
  else if (production && passwordProblems(password, email).length) problem = `ADMIN_PASSWORD is too weak: it ${passwordProblems(password, email)[0].message}.`;
  else if (await userByEmail(email)) problem = "An account with ADMIN_EMAIL exists but is not an active admin. Fix it in the database or choose another ADMIN_EMAIL.";
  if (problem) {
    log("error", `no admin account: ${problem}`);
    return { created: false, problem };
  }
  await db.insert(users).values({
    id: newId(), email: normalizeEmail(email), name: "School admin", role: "admin", passwordHash: await hashPassword(password), mustChangePassword: production,
  });
  log("info", "first admin account created", undefined, { email: normalizeEmail(email) });
  if (!production && !env().adminPassword) process.stdout.write(`\nStudio admin sign-in (local mode): ${LOCAL_ADMIN.email} / ${LOCAL_ADMIN.password}\n\n`);
  return { created: true, email: normalizeEmail(email) };
}
