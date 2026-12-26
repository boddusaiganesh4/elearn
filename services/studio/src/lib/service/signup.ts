/** Making your own account, and signing in with Google or Microsoft. */
import { sendMail } from "@/lib/mail";
import { signupEmail } from "@/lib/emails";
import { and, eq, gt, lt } from "drizzle-orm";
import { db } from "@/db";
import { authFlows, identities, sessions, users } from "@/db/schema";
import {
  authenticate, cleanName, CLIENT_HEADER, emailProblems, hashPassword, nameProblems, newId, newSession, normalizeEmail, passwordProblems, readCookie,
  record, sessionCookie, sha256, type Actor,
} from "@/lib/auth/core";
import { authorizeUrl, configured, newFlow, redeem, type Identity, type Provider } from "@/lib/auth/oauth";
import { env } from "@/lib/env";
import { ApiError, fail } from "@/lib/http-errors";
import { log } from "@/lib/log";
import { underLimit, inBackground, signInLink } from "@/lib/service/accounts";
import type { FieldError } from "@/lib/schemas";

const FLOW_COOKIE = "alp_oauth";
const SIGNUP_COOKIE = "alp_signup";
const FLOW_SECONDS = 10 * 60;
const SIGNUP_SECONDS = 20 * 60;
const SIGNUP_ROLES = ["teacher", "reviewer"] as const;

const cookie = (name: string, value: string, maxAge: number) =>
  `${name}=${value}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${maxAge}${env().origin.startsWith("https://") ? "; Secure" : ""}`;

/** A 302 to a page of the studio (or to the provider), with any cookies. */
function redirect(to: string, cookies: string[] = []): Response {
  const headers = new Headers({ Location: to.startsWith("/") ? `${env().origin}${to}` : to, "Cache-Control": "no-store" });
  for (const c of cookies) headers.append("Set-Cookie", c);
  return new Response(null, { status: 302, headers });
}

async function remember(secret: string, kind: "flow" | "signup" | "app", data: Record<string, unknown>, seconds: number) {
  await db.delete(authFlows).where(lt(authFlows.expiresAt, new Date()));
  await db.insert(authFlows).values({ idHash: sha256(secret), kind, data, expiresAt: new Date(Date.now() + seconds * 1000) });
}

async function recall<T>(secret: string | null, kind: "flow" | "signup" | "app"): Promise<T | null> {
  if (!secret) return null;
  const [row] = await db.select().from(authFlows).where(and(eq(authFlows.idHash, sha256(secret)), eq(authFlows.kind, kind), gt(authFlows.expiresAt, new Date())));
  return (row?.data as T) ?? null;
}

const forget = (secret: string) => db.delete(authFlows).where(eq(authFlows.idHash, sha256(secret)));

// ---------------------------------------------------------------- Google / Microsoft

/** `returnTo` is set when the learner app started the sign-in: that is where the browser is sent back, with a one-time code. */
type StoredFlow = { provider: Provider; verifier: string; nonce: string; userId?: string; returnTo?: string };

/** The Android app's own address scheme. The app opens from it when the browser is sent back. */
const APP_SCHEME = "app.elearn.learner:";
const APP_CODE_SECONDS = 120;

/** Where a sign-in started by the learner app may send the browser back: the app's scheme, or a learner address this studio already trusts. */
function allowedReturn(raw: string): string | null {
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    return null;
  }
  if (url.protocol === APP_SCHEME) return url.toString();
  return [env().learnerOrigin, ...env().corsOrigins].includes(url.origin) ? url.toString() : null;
}

/** The return address with the answer added. The learner web app keeps its page after #, so the answer goes inside it. */
function withAnswer(to: string, answer: Record<string, string>): string {
  const url = new URL(to);
  const query = new URLSearchParams(answer).toString();
  if (url.hash) url.hash = `${url.hash}${url.hash.includes("?") ? "&" : "?"}${query}`;
  else for (const [k, v] of Object.entries(answer)) url.searchParams.set(k, v);
  return url.toString();
}

/** Sends the browser to the provider. `link` connects the account to the person who is signed in. */
export async function startOAuth(req: Request, provider: Provider): Promise<Response> {
  const params = new URL(req.url).searchParams;
  const linking = params.get("intent") === "link";
  const fromApp = params.get("client") === "app";
  const returnTo = fromApp ? allowedReturn(params.get("return") ?? "") : null;
  if (fromApp && !returnTo) throw fail.validation("The studio does not send people back to that address.", [{ path: "return", message: "is not allowed" }]);
  if (!configured(provider)) {
    if (returnTo) return redirect(withAnswer(returnTo, { error: "provider_off", provider }));
    return redirect(linking ? `/settings?error=provider_off` : `/login?error=provider_off&provider=${provider}`);
  }
  const actor = linking && !returnTo ? await authenticate(req).catch(() => null) : null;
  if (linking && !returnTo && !actor) return redirect("/login");
  const flow = newFlow();
  await remember(flow.state, "flow", { provider, verifier: flow.verifier, nonce: flow.nonce, ...(actor ? { userId: actor.userId } : {}), ...(returnTo ? { returnTo } : {}) } satisfies StoredFlow, FLOW_SECONDS);
  return redirect(authorizeUrl(provider, flow), [cookie(FLOW_COOKIE, flow.state, FLOW_SECONDS)]);
}

async function signedIn(user: typeof users.$inferSelect, provider: Provider, cookies: string[]): Promise<Response> {
  const session = await newSession(user.id, "web");
  await record({ userId: user.id, name: user.name }, "sign_in", {}, { client: "web", provider });
  return redirect("/", [...cookies, sessionCookie(session.token, session.maxAgeSeconds)]);
}

const connect = (id: Identity, userId: string) =>
  db.insert(identities).values({ provider: id.provider, subject: id.subject, userId, email: id.email }).onConflictDoNothing();

/** Where the provider sends the browser back. Every outcome is a redirect to a page that explains it. */
export async function finishOAuth(req: Request, provider: Provider): Promise<Response> {
  const query = new URL(req.url).searchParams;
  const state = query.get("state") ?? "";
  const done = [cookie(FLOW_COOKIE, "", 0)];
  const back = (error: string) => redirect(`/login?error=${error}&provider=${provider}`, done);

  // The state must be the one we gave this browser: otherwise someone else's sign-in could be planted here.
  const flow = state && readCookie(req, FLOW_COOKIE) === state ? await recall<StoredFlow>(state, "flow") : null;
  if (!flow || flow.provider !== provider) return back("expired");
  await forget(state);
  const code = query.get("code");
  if (flow.returnTo) return finishForApp(provider, flow.returnTo, flow, code, done);
  if (!code) return flow.userId ? redirect("/settings?error=cancelled", done) : back("cancelled");

  let id: Identity;
  try {
    id = await redeem(provider, code, flow);
  } catch (e) {
    log("error", "sign-in with a provider failed", undefined, { provider, error: e instanceof Error ? e.message.slice(0, 200) : "unknown" });
    return flow.userId ? redirect("/settings?error=failed", done) : back("failed");
  }
  const [linked] = await db.select().from(identities).where(and(eq(identities.provider, provider), eq(identities.subject, id.subject)));

  if (flow.userId) {
    // Connecting from Settings: the person must still be signed in as whoever started it.
    const actor = await authenticate(req).catch(() => null);
    if (actor?.userId !== flow.userId) return back("expired");
    if (linked && linked.userId !== actor.userId) return redirect("/settings?error=in_use", done);
    await connect(id, actor.userId);
    return redirect(`/settings?linked=${provider}`, done);
  }

  const byId = linked ? (await db.select().from(users).where(eq(users.id, linked.userId)))[0] : undefined;
  const user = byId ?? (await db.select().from(users).where(eq(users.email, normalizeEmail(id.email))))[0];
  if (user) {
    if (!byId && !id.emailTrusted) return back("link_first");
    if (user.disabledAt) return back("disabled");
    if (user.role === "student") return back("student");
    if (!byId) {
      // A password nobody proved they were entitled to (typed at sign-up, or a temporary one the admin also knows) stops working.
      if (!user.emailVerified || user.mustChangePassword) {
        await db.update(users).set({ passwordHash: null, mustChangePassword: false, emailVerified: true }).where(eq(users.id, user.id));
        await db.delete(sessions).where(eq(sessions.userId, user.id));
      }
      await connect(id, user.id);
    }
    return signedIn(user, provider, done);
  }

  if (!env().selfSignup) return back("no_account");
  const ticket = newFlow().state;
  await remember(ticket, "signup", id, SIGNUP_SECONDS);
  return redirect("/register?finish=1", [...done, cookie(SIGNUP_COOKIE, ticket, SIGNUP_SECONDS)]);
}

/**
 * The end of a sign-in the learner app started. Only students sign in here (teachers use the studio), and nobody makes an
 * account this way: the teacher has already added the student. The browser is sent back to the app with a one-time code,
 * never with the session itself, and the app swaps the code for its session (exchangeAppCode).
 */
async function finishForApp(provider: Provider, returnTo: string, flow: StoredFlow, code: string | null, done: string[]): Promise<Response> {
  const to = (answer: Record<string, string>) => redirect(withAnswer(returnTo, { provider, ...answer }), done);
  if (!code) return to({ error: "cancelled" });
  let id: Identity;
  try {
    id = await redeem(provider, code, flow);
  } catch (e) {
    log("error", "sign-in with a provider failed", undefined, { provider, error: e instanceof Error ? e.message.slice(0, 200) : "unknown" });
    return to({ error: "failed" });
  }
  const [linked] = await db.select().from(identities).where(and(eq(identities.provider, provider), eq(identities.subject, id.subject)));
  const byId = linked ? (await db.select().from(users).where(eq(users.id, linked.userId)))[0] : undefined;
  const user = byId ?? (await db.select().from(users).where(eq(users.email, normalizeEmail(id.email))))[0];
  if (!user) return to({ error: "no_account" });
  if (!byId && !id.emailTrusted) return to({ error: "link_first" });
  if (user.disabledAt) return to({ error: "disabled" });
  if (user.role !== "student") return to({ error: "staff" });
  if (!byId) {
    // The temporary password the teacher chose is known to the teacher too: once the real owner arrives it stops working.
    if (!user.emailVerified || user.mustChangePassword) {
      await db.update(users).set({ passwordHash: null, mustChangePassword: false, emailVerified: true }).where(eq(users.id, user.id));
      await db.delete(sessions).where(eq(sessions.userId, user.id));
    }
    await connect(id, user.id);
  }
  const ticket = newFlow().state;
  await remember(ticket, "app", { userId: user.id, provider }, APP_CODE_SECONDS);
  return to({ code: ticket });
}

/** The learner app swaps the one-time code it was sent back with for its own session. A code works once, for two minutes. */
export async function exchangeAppCode(req: Request, body: unknown) {
  if (!underLimit(`oauth-exchange:${req.headers.get("x-forwarded-for")?.split(",")[0].trim() || "local"}`, 30)) {
    throw new ApiError(429, "quota_exhausted", "Too many tries. Wait a minute and sign in again.", { retryAfterSeconds: 60 });
  }
  const code = typeof (body as { code?: unknown } | null)?.code === "string" ? (body as { code: string }).code : "";
  const expired = () => fail.validation("That sign-in has expired. Start it again.", [{ path: "/code", message: "is not valid" }]);
  const found = code ? await recall<{ userId: string; provider: Provider }>(code, "app") : null;
  if (!found) throw expired();
  await forget(code);
  const [user] = await db.select().from(users).where(eq(users.id, found.userId));
  if (!user || user.disabledAt || user.role !== "student") throw expired();
  const session = await newSession(user.id, "app");
  await record({ userId: user.id, name: user.name }, "sign_in", {}, { client: "app", provider: found.provider });
  return {
    user: { id: user.id, name: user.name, email: user.email, role: user.role, mustChangePassword: user.mustChangePassword },
    token: session.token,
    expiresAt: session.expiresAt.toISOString(),
  };
}

/** Who is half way through signing up with a provider, for the rest of the form. */
export async function pendingSignup(req: Request): Promise<Pick<Identity, "provider" | "name" | "email">> {
  const id = await recall<Identity>(readCookie(req, SIGNUP_COOKIE), "signup");
  if (!id) throw fail.notFound("There is no sign-up waiting. Start again.");
  return { provider: id.provider, name: id.name, email: id.email };
}

// ---------------------------------------------------------------- creating the account

/**
 * A teacher or reviewer makes their own account and is signed in. It can do nothing with classes until the school admin
 * verifies it. With `useProvider` the email comes from the Google or Microsoft sign-in and there is no password.
 */
export async function register(req: Request, body: unknown): Promise<Response> {
  if (!env().selfSignup) throw new ApiError(403, "forbidden", "Creating your own account is turned off. Ask your school admin.");
  // Browsers cannot add this header cross-site, so another site cannot sign someone in here.
  if (req.headers.get(CLIENT_HEADER) !== "web") throw new ApiError(403, "forbidden", "Create accounts from the studio page.");
  if (!underLimit(`register:${req.headers.get("x-forwarded-for")?.split(",")[0].trim() || "local"}`, 10)) {
    throw new ApiError(429, "quota_exhausted", "Too many new accounts from here. Wait a few minutes and try again.", { retryAfterSeconds: 900 });
  }
  const b = (body ?? {}) as { name?: unknown; email?: unknown; role?: unknown; school?: unknown; password?: unknown; acceptTerms?: unknown; useProvider?: unknown };
  const ticket = readCookie(req, SIGNUP_COOKIE);
  const id = b.useProvider === true ? await recall<Identity>(ticket, "signup") : null;
  if (b.useProvider === true && !id) throw fail.validation("That sign-up took too long. Start again with the Google or Microsoft button.");

  const email = id?.email ?? (typeof b.email === "string" ? b.email : "");
  const school = typeof b.school === "string" ? b.school.trim().replace(/\s+/g, " ") : "";
  const role = b.role as (typeof SIGNUP_ROLES)[number];
  const errors: FieldError[] = [...nameProblems(b.name), ...emailProblems(email)];
  if (!SIGNUP_ROLES.includes(role)) errors.push({ path: "/role", message: "must be teacher or reviewer" });
  if (school.length < 2 || school.length > 100) errors.push({ path: "/school", message: "must be 2 to 100 characters" });
  if (!id) errors.push(...passwordProblems(b.password, email));
  if (b.acceptTerms !== true) errors.push({ path: "/acceptTerms", message: "must be accepted" });
  if (errors.length) throw fail.validation("Check the highlighted fields.", errors);

  const address = normalizeEmail(email);
  const taken = () => fail.validation("Someone already has an account with that email address. Sign in instead.", [{ path: "/email", message: "is taken" }]);
  if ((await db.select({ id: users.id }).from(users).where(eq(users.email, address))).length) throw taken();
  const [user] = await db.insert(users).values({
    id: newId(), email: address, name: cleanName(b.name as string), role, school,
    passwordHash: id ? null : await hashPassword(b.password as string),
    approved: false, emailVerified: id?.emailTrusted ?? false,
  }).onConflictDoNothing().returning();
  if (!user) throw taken();
  if (id) {
    await connect(id, user.id);
    await forget(ticket!);
  }
  await record({ userId: user.id, name: user.name }, "user_created", {}, { email: user.email, role: user.role, selfSignup: true, ...(id ? { provider: id.provider } : {}) });
  inBackground("sign-up", async () => sendMail(signupEmail(user.email, {
    name: user.name, url: signInLink(user.role), role: user.role, provider: id ? (id.provider === "google" ? "Google" : "Microsoft") : undefined,
  })));
  const session = await newSession(user.id, "web");
  const headers = new Headers({ "Content-Type": "application/json" });
  headers.append("Set-Cookie", sessionCookie(session.token, session.maxAgeSeconds));
  headers.append("Set-Cookie", cookie(SIGNUP_COOKIE, "", 0));
  return new Response(JSON.stringify({ user: { id: user.id, name: user.name, email: user.email, role: user.role, mustChangePassword: false } }), { status: 201, headers });
}

// ---------------------------------------------------------------- disconnecting

export async function disconnect(actor: Actor, provider: Provider) {
  const [user] = await db.select().from(users).where(eq(users.id, actor.userId));
  const mine = await db.select().from(identities).where(eq(identities.userId, actor.userId));
  if (!mine.some((i) => i.provider === provider)) throw fail.notFound("That account is not connected.");
  if (!user.passwordHash && mine.every((i) => i.provider === provider)) throw fail.conflict("Set a password first, or you could not sign in any more.");
  await db.delete(identities).where(and(eq(identities.userId, actor.userId), eq(identities.provider, provider)));
}
