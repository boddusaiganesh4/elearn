import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { eq, sql } from "drizzle-orm";
import { db } from "@/db";
import { identities, users } from "@/db/schema";
import { ADMIN, ctx, openapiErrors, read, request, seedAdmin, startRegistryDouble, type RegistryDouble } from "./helpers";
import * as configRoute from "@/app/v1/auth/config/route";
import * as registerRoute from "@/app/v1/auth/register/route";
import * as startRoute from "@/app/v1/auth/oauth/[provider]/start/route";
import * as callbackRoute from "@/app/v1/auth/oauth/[provider]/callback/route";
import * as pendingRoute from "@/app/v1/auth/oauth/pending/route";
import * as loginRoute from "@/app/v1/auth/login/route";
import * as meRoute from "@/app/v1/me/route";
import * as identityRoute from "@/app/v1/me/identities/[provider]/route";
import * as usersRoute from "@/app/v1/users/route";
import * as userRoute from "@/app/v1/users/[id]/route";
import * as classesRoute from "@/app/v1/classes/route";
import * as membersRoute from "@/app/v1/classes/[classCode]/members/route";
import * as overviewRoute from "@/app/v1/overview/route";
import { resetAuthThrottle } from "@/lib/http";
import { hashPassword, newId } from "@/lib/auth/core";
import { resetResetLimits } from "@/lib/service/accounts";
import { passwordStrength } from "@/lib/web/strength";

let reg: RegistryDouble;
const PASS = "green leaves cook sunlight";
const form = { name: "Priya Menon", email: "priya@greenwood.example", role: "teacher", school: "Greenwood Secondary", password: PASS, acceptTerms: true };

beforeAll(async () => {
  reg = await startRegistryDouble();
  process.env.REGISTRY_URL = reg.url;
});
afterAll(() => reg.close());
beforeEach(async () => {
  await db.execute(sql`TRUNCATE studio_users, studio_sessions, studio_password_resets, studio_identities, studio_auth_flows, studio_class_members, studio_classes, studio_audit CASCADE`);
  await seedAdmin();
  resetAuthThrottle();
  resetResetLimits();
  Object.assign(process.env, { GOOGLE_CLIENT_ID: "g-client", GOOGLE_CLIENT_SECRET: "g-secret", MICROSOFT_CLIENT_ID: "m-client", MICROSOFT_CLIENT_SECRET: "m-secret" });
});
afterEach(() => {
  for (const k of ["GOOGLE_CLIENT_ID", "GOOGLE_CLIENT_SECRET", "MICROSOFT_CLIENT_ID", "MICROSOFT_CLIENT_SECRET", "SELF_SIGNUP"]) delete process.env[k];
  vi.unstubAllGlobals();
});

type H = (r: Request, c: never) => Promise<Response>;
const call = async (h: H, req: Request, params: Record<string, string> = {}) => read(await h(req, ctx(params) as never));
const web = (method: string, url: string, body?: unknown, cookie = "") => request(method, url, body, { "x-studio-client": "web", ...(cookie ? { cookie } : {}) }, false);
const cookies = (r: { headers: Headers }) => r.headers.getSetCookie().map((c) => c.split(";")[0]).filter((c) => !c.endsWith("="));
const sessionOf = (r: { headers: Headers }) => cookies(r).find((c) => c.startsWith("alp_studio_session=")) ?? "";
const where = (r: { headers: Headers }) => (r.headers.get("location") ?? "").replace("http://localhost:8102", "");
const signUp = (body: unknown = form, cookie = "") => call(registerRoute.POST, web("POST", "/v1/auth/register", body, cookie));
const myself = async (cookie: string) => (await call(meRoute.GET, web("GET", "/v1/me", undefined, cookie))).body;
const newClass = (cookie: string) => call(classesRoute.POST, web("POST", "/v1/classes", { name: "Class 7 Science", subject: "Science", grade: 7, language: "hi" }, cookie));
async function account(email: string, extra: Partial<typeof users.$inferInsert> = {}) {
  const [u] = await db.insert(users).values({ id: newId(), name: "Ravi Teja", email, role: "teacher", passwordHash: await hashPassword(PASS), ...extra }).returning();
  return u;
}

/**
 * The whole round trip: start, then the provider sends the browser back and its token endpoint answers with `claims`.
 * `cookie` is a signed-in session, for connecting an account.
 */
async function providerSignIn(provider: "google" | "microsoft", claims: Record<string, unknown>, opts: { cookie?: string; state?: string } = {}) {
  const start = await call(startRoute.GET, web("GET", `/v1/auth/oauth/${provider}/start${opts.cookie ? "?intent=link" : ""}`, undefined, opts.cookie), { provider });
  expect(start.status).toBe(302);
  const to = new URL(start.headers.get("location")!);
  const base = provider === "google"
    ? { iss: "https://accounts.google.com", aud: "g-client" }
    : { iss: "https://login.microsoftonline.com/tenant-1/v2.0", tid: "tenant-1", aud: "m-client" };
  const payload = { ...base, exp: Math.floor(Date.now() / 1000) + 600, nonce: to.searchParams.get("nonce"), ...claims };
  const asked: URLSearchParams[] = [];
  vi.stubGlobal("fetch", async (url: string, init: RequestInit) => {
    asked.push(init.body as URLSearchParams);
    return new Response(JSON.stringify({ id_token: `x.${Buffer.from(JSON.stringify(payload)).toString("base64url")}.y` }), { status: 200 });
  });
  const flowCookie = cookies(start).find((c) => c.startsWith("alp_oauth="))!;
  const state = opts.state ?? to.searchParams.get("state")!;
  const back = await call(callbackRoute.GET, web("GET", `/v1/auth/oauth/${provider}/callback?code=abc&state=${state}`, undefined, [flowCookie, opts.cookie].filter(Boolean).join("; ")), { provider });
  vi.unstubAllGlobals();
  return { start: to, back, asked: asked[0] };
}

describe("making your own account", () => {
  it("signs the teacher in but keeps classes closed until the admin verifies them", async () => {
    const r = await signUp();
    expect(r.status, JSON.stringify(r.body)).toBe(201);
    const cookie = sessionOf(r);
    const me = await myself(cookie);
    expect(openapiErrors("Me", me)).toEqual([]);
    expect(me).toMatchObject({ role: "teacher", approved: false, hasPassword: true, providers: [], classes: [] });
    expect((await newClass(cookie)).status).toBe(403);

    const admin = await call(overviewRoute.GET, request("GET", "/v1/overview"));
    expect(admin.body.pendingAccounts).toBe(1);
    const listed = (await call(usersRoute.GET, request("GET", "/v1/users"))).body as { id: string; email: string; approved: boolean; school?: string; emailVerified: boolean }[];
    const mine = listed.find((u) => u.email === form.email)!;
    expect(mine).toMatchObject({ approved: false, emailVerified: false, school: "Greenwood Secondary" });
    const patched = await call(userRoute.PATCH, request("PATCH", `/v1/users/${mine.id}`, { approved: true }), { id: mine.id });
    expect(patched.status).toBe(200);
    expect(openapiErrors("User", patched.body)).toEqual([]);
    expect((await newClass(cookie)).status).toBe(201);
  });

  it("an unverified account cannot be added to someone's class", async () => {
    await signUp();
    const owner = await account("owner@greenwood.example");
    const login = await call(loginRoute.POST, web("POST", "/v1/auth/login", { email: owner.email, password: PASS }));
    const code = (await newClass(sessionOf(login))).body.classCode as string;
    const added = await call(membersRoute.POST, web("POST", `/v1/classes/${code}/members`, { email: form.email, role: "teacher" }, sessionOf(login)), { classCode: code });
    expect(added.status).toBe(422);
  });

  it("checks every field, refuses admin and student, a taken email, a missing header and SELF_SIGNUP=off", async () => {
    const bad = await signUp({ name: "P", email: "nope", role: "admin", school: "", password: "abc", acceptTerms: false });
    expect(bad.status).toBe(422);
    expect((bad.body.errors as { path: string }[]).map((e) => e.path).sort()).toEqual(["/acceptTerms", "/email", "/name", "/password", "/role", "/school"]);
    expect((await signUp({ ...form, role: "student" })).status).toBe(422);
    expect((await signUp({ ...form, email: ADMIN.email })).body.errors[0].path).toBe("/email");
    expect((await call(registerRoute.POST, request("POST", "/v1/auth/register", form, {}, false))).status).toBe(403);
    process.env.SELF_SIGNUP = "off";
    expect((await signUp()).status).toBe(403);
    expect((await call(configRoute.GET, web("GET", "/v1/auth/config"))).body).toMatchObject({ selfSignup: false, providers: { google: true, microsoft: true } });
  });
});

describe("Google and Microsoft", () => {
  it("sends the browser away with state, nonce and PKCE, and says so when the provider is not set up", async () => {
    const { start, asked } = await providerSignIn("google", { sub: "g-1", email: "new@gmail.com", name: "New Person" });
    expect(start.origin).toBe("https://accounts.google.com");
    expect(start.searchParams.get("redirect_uri")).toBe("http://localhost:8102/v1/auth/oauth/google/callback");
    expect(start.searchParams.get("code_challenge_method")).toBe("S256");
    expect(asked.get("code_verifier")).toBeTruthy();
    delete process.env.GOOGLE_CLIENT_ID;
    const off = await call(startRoute.GET, web("GET", "/v1/auth/oauth/google/start"), { provider: "google" });
    expect(where(off)).toBe("/login?error=provider_off&provider=google");
    expect((await call(startRoute.GET, web("GET", "/v1/auth/oauth/other/start"), { provider: "other" })).status).toBe(404);
  });

  it("a new person finishes the form and gets an account with no password", async () => {
    const { back } = await providerSignIn("google", { sub: "g-2", email: "asha@gmail.com", name: "Asha Kumar" });
    expect(where(back)).toBe("/register?finish=1");
    expect(sessionOf(back)).toBe("");
    const ticket = cookies(back).find((c) => c.startsWith("alp_signup="))!;
    const waiting = await call(pendingRoute.GET, web("GET", "/v1/auth/oauth/pending", undefined, ticket));
    expect(waiting.body).toEqual({ provider: "google", name: "Asha Kumar", email: "asha@gmail.com" });

    // The email comes from Google, whatever the form says.
    const made = await signUp({ name: "Asha Kumar", email: "someone@else.example", role: "teacher", school: "Greenwood", acceptTerms: true, useProvider: true }, ticket);
    expect(made.status, JSON.stringify(made.body)).toBe(201);
    expect(await myself(sessionOf(made))).toMatchObject({ email: "asha@gmail.com", approved: false, hasPassword: false, providers: ["google"] });
    const again = await providerSignIn("google", { sub: "g-2", email: "asha@gmail.com" });
    expect(where(again.back)).toBe("/");
    expect(sessionOf(again.back)).not.toBe("");
  });

  it("a trusted Google address joins the existing account", async () => {
    const u = await account("ravi@greenwood.example");
    const { back } = await providerSignIn("google", { sub: "g-3", email: u.email, email_verified: true, hd: "greenwood.example" });
    expect(where(back)).toBe("/");
    expect((await myself(sessionOf(back))).id).toBe(u.id);
    expect((await db.select().from(users).where(eq(users.id, u.id)))[0].passwordHash).toBeTruthy();
  });

  it("an address nobody can vouch for never takes over an account", async () => {
    const u = await account("ravi@greenwood.example");
    // A verified address on a domain Google does not host, and a Microsoft email claim without domain-owner proof.
    const google = await providerSignIn("google", { sub: "g-4", email: u.email, email_verified: true });
    const microsoft = await providerSignIn("microsoft", { sub: "m-1", oid: "o-1", email: u.email });
    for (const r of [google, microsoft]) {
      expect(where(r.back)).toContain("/login?error=link_first");
      expect(sessionOf(r.back)).toBe("");
    }
    expect(await db.select().from(identities)).toHaveLength(0);
  });

  it("a password typed by someone who never proved the address stops working when the real owner arrives", async () => {
    const r = await signUp();
    const squatter = sessionOf(r);
    const { back } = await providerSignIn("microsoft", { sub: "m-2", oid: "o-2", email: form.email, xms_edov: true });
    expect(where(back)).toBe("/");
    expect((await call(meRoute.GET, web("GET", "/v1/me", undefined, squatter))).status).toBe(401);
    expect((await call(loginRoute.POST, web("POST", "/v1/auth/login", { email: form.email, password: PASS }))).status).toBe(401);
  });

  it("connects from Settings, then disconnects only if another way in remains", async () => {
    const u = await account("meena@greenwood.example");
    const cookie = sessionOf(await call(loginRoute.POST, web("POST", "/v1/auth/login", { email: u.email, password: PASS })));
    const { back } = await providerSignIn("microsoft", { sub: "m-3", oid: "o-3", email: "meena.personal@outlook.example" }, { cookie });
    expect(where(back)).toBe("/settings?linked=microsoft");
    expect((await myself(cookie)).providers).toEqual(["microsoft"]);
    const remove = () => call(identityRoute.DELETE, web("DELETE", "/v1/me/identities/microsoft", undefined, cookie), { provider: "microsoft" });
    await db.update(users).set({ passwordHash: null }).where(eq(users.id, u.id));
    expect((await remove()).status).toBe(409);
    await db.update(users).set({ passwordHash: "scrypt$1$1$1$a$b" }).where(eq(users.id, u.id));
    expect((await remove()).status).toBe(204);
  });

  it("refuses a wrong state, a token for another app, a student and a disabled account", async () => {
    expect(where((await providerSignIn("google", { sub: "g-5", email: "a@gmail.com" }, { state: "forged" })).back)).toContain("error=expired");
    for (const claims of [{ aud: "someone-else" }, { iss: "https://evil.example" }, { nonce: "other" }, { exp: 1 }]) {
      expect(where((await providerSignIn("google", { sub: "g-6", email: "b@gmail.com", ...claims })).back)).toContain("error=failed");
    }
    await account("pupil@gmail.com", { role: "student" });
    await account("gone@gmail.com", { disabledAt: new Date() });
    expect(where((await providerSignIn("google", { sub: "g-7", email: "pupil@gmail.com" })).back)).toContain("error=student");
    expect(where((await providerSignIn("google", { sub: "g-8", email: "gone@gmail.com" })).back)).toContain("error=disabled");
  });
});

describe("password strength", () => {
  it("counts length first and marks repetition and the email address down", () => {
    expect(passwordStrength("short", 8)).toBe(0);
    expect(passwordStrength("aaaaaaaaaaaaaaaaaaaa", 8)).toBe(1);
    expect(passwordStrength("priyamenon2026", 8, "priyamenon@school.example")).toBe(1);
    expect(passwordStrength("magnets1", 8)).toBe(1);
    expect(passwordStrength("iron filings here", 8)).toBe(3);
    expect(passwordStrength("Iron filings, 4 poles!", 8)).toBe(4);
  });
});
