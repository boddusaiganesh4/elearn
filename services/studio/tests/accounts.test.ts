import "dotenv/config";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { and, desc, eq, sql } from "drizzle-orm";
import { db } from "@/db";
import { audit, classMembers, commonsSaves, commonsTerms, drafts, passwordResets, sessions, users } from "@/db/schema";
import * as commonsRoute from "@/app/v1/commons/route";
import * as commonsTermsRoute from "@/app/v1/commons/terms/route";
import * as commonsTermRoute from "@/app/v1/commons/terms/[id]/route";
import * as commonsVerifiedRoute from "@/app/v1/commons/terms/[id]/verified/route";
import { ADMIN, ctx, openapiErrors, read, request, seedAdmin, startPipelineDouble, startRegistryDouble, type PipelineDouble, type RegistryDouble } from "./helpers";
import * as configRoute from "@/app/v1/auth/config/route";
import * as loginRoute from "@/app/v1/auth/login/route";
import * as forgotRoute from "@/app/v1/auth/forgot/route";
import * as resetRoute from "@/app/v1/auth/reset/route";
import * as logoutRoute from "@/app/v1/auth/logout/route";
import * as meRoute from "@/app/v1/me/route";
import * as myClassesRoute from "@/app/v1/me/classes/route";
import * as mePassword from "@/app/v1/me/password/route";
import * as usersRoute from "@/app/v1/users/route";
import * as userRoute from "@/app/v1/users/[id]/route";
import * as userPassword from "@/app/v1/users/[id]/password/route";
import * as membersRoute from "@/app/v1/classes/[classCode]/members/route";
import * as memberRoute from "@/app/v1/classes/[classCode]/members/[userId]/route";
import * as classAudit from "@/app/v1/classes/[classCode]/audit/route";
import * as allAudit from "@/app/v1/audit/route";
import * as classesRoute from "@/app/v1/classes/route";
import * as overviewRoute from "@/app/v1/overview/route";
import * as classRoute from "@/app/v1/classes/[classCode]/route";
import * as chaptersRoute from "@/app/v1/classes/[classCode]/chapters/route";
import * as textbooksRoute from "@/app/v1/classes/[classCode]/textbooks/route";
import * as sourcesRoute from "@/app/v1/classes/[classCode]/chapters/[chapterId]/sources/route";
import * as generateRoute from "@/app/v1/classes/[classCode]/chapters/[chapterId]/draft/generate/route";
import * as draftRoute from "@/app/v1/classes/[classCode]/chapters/[chapterId]/draft/route";
import * as lockRoute from "@/app/v1/classes/[classCode]/chapters/[chapterId]/lock/route";
import * as approveRoute from "@/app/v1/classes/[classCode]/chapters/[chapterId]/approve/route";
import * as restartRoute from "@/app/v1/classes/[classCode]/chapters/[chapterId]/restart/route";
import * as pageRoute from "@/app/v1/classes/[classCode]/chapters/[chapterId]/sources/[sourceId]/pages/[page]/route";
import * as layoutRoute from "@/app/v1/classes/[classCode]/chapters/[chapterId]/sources/[sourceId]/pages/[page]/layout/route";
import * as figureRoute from "@/app/v1/classes/[classCode]/chapters/[chapterId]/figures/[draftId]/[figureId]/route";
import * as chapterRoute from "@/app/v1/classes/[classCode]/chapters/[chapterId]/route";
import { resetAuthThrottle } from "@/lib/http";
import { hashPassword, newId, newSession } from "@/lib/auth/core";
import { ensureAdmin, LOCAL_ADMIN, resetResetLimits } from "@/lib/service/accounts";
import { inviteEmail } from "@/lib/emails";
import { madeUpAddress } from "@/lib/mail";

// Outgoing mail is captured instead of sent.
const mail = vi.hoisted(() => ({ sent: [] as { to: string; subject: string; text: string; html?: string }[] }));
vi.mock("@/lib/mail", async (original) => ({
  ...(await original<typeof import("@/lib/mail")>()),
  mailConfigured: () => true,
  sendMail: async (m: { to: string; subject: string; text: string }) => { mail.sent.push(m); return "sent"; },
}));

let pipe: PipelineDouble;
let reg: RegistryDouble;
const CH = "how-plants-make-food";
const PASS = "green leaves cook sunlight";

beforeAll(async () => {
  pipe = await startPipelineDouble();
  reg = await startRegistryDouble();
  process.env.PIPELINE_URL = pipe.url;
  process.env.REGISTRY_URL = reg.url;
});
afterAll(async () => {
  await pipe.close();
  await reg.close();
});
beforeEach(async () => {
  await db.execute(sql`TRUNCATE studio_users, studio_sessions, studio_password_resets, studio_class_members, studio_audit,
    studio_locks, studio_drafts, studio_chapters, studio_classes CASCADE`);
  await seedAdmin();
  resetAuthThrottle();
  resetResetLimits();
  mail.sent.length = 0;
  pipe.state.mode = "succeed";
  pipe.state.down = false;
  reg.state.down = false;
});
afterEach(() => {
  delete process.env.STUDIO_MODE;
  delete process.env.ADMIN_EMAIL;
  delete process.env.ADMIN_PASSWORD;
  delete process.env.PASSWORD_MIN_LENGTH;
});

// ------------------------------------------------------------------ helpers

type H = (r: Request, c: never) => Promise<Response>;
const call = async (h: H, req: Request, params: Record<string, string> = {}) => read(await h(req, ctx(params) as never));
/** A request from the studio page of a signed-in person: session cookie plus the client header. */
const as = (cookie: string, method: string, url: string, body?: unknown, extra: Record<string, string> = {}) =>
  request(method, url, body, { cookie, "x-studio-client": "web", ...extra }, false);
/** A request from the learner app or a script: the session token as a bearer token. */
const bearer = (token: string, method: string, url: string, body?: unknown) => request(method, url, body, { Authorization: `Bearer ${token}` }, false);
const anon = (method: string, url: string, body?: unknown, extra: Record<string, string> = {}) => request(method, url, body, extra, false);
const cookieOf = (r: { headers: Headers }) => (r.headers.get("set-cookie") ?? "").split(";")[0];

async function makeUser(name: string, email: string, role: "admin" | "teacher" | "reviewer" | "student", password = PASS) {
  const id = newId();
  await db.insert(users).values({ id, name, email, role, passwordHash: await hashPassword(password) });
  return { id, name, email, role };
}
/** Signs in on the studio page and returns the session cookie. */
async function webLogin(email: string, password = PASS) {
  const r = await call(loginRoute.POST, anon("POST", "/v1/auth/login", { email, password }, { "x-studio-client": "web" }));
  expect(r.status, JSON.stringify(r.body)).toBe(200);
  return cookieOf(r);
}
/** Signs in like the learner app and returns the bearer token. */
async function appLogin(email: string, password = PASS) {
  const r = await call(loginRoute.POST, anon("POST", "/v1/auth/login", { email, password }));
  expect(r.status, JSON.stringify(r.body)).toBe(200);
  return r.body.token as string;
}
async function teacher(name: string, email: string) {
  const u = await makeUser(name, email, "teacher");
  return { ...u, cookie: await webLogin(email) };
}

async function newClassAs(cookie: string) {
  const r = await call(classesRoute.POST, as(cookie, "POST", "/v1/classes", { name: "Class 7 Science", subject: "Science", grade: 7, language: "hi" }));
  expect(r.status, JSON.stringify(r.body)).toBe(201);
  return r.body.classCode as string;
}

async function approvedChapterAs(cookie: string, code: string) {
  const p = { classCode: code, chapterId: CH };
  const base = `/v1/classes/${code}/chapters/${CH}`;
  expect((await call(chaptersRoute.POST, as(cookie, "POST", `/v1/classes/${code}/chapters`, { chapterId: CH, title: "How plants make food" }), { classCode: code })).status).toBe(201);
  const form = new FormData();
  form.append("file", new File(["chapter text"], "pasted.txt", { type: "text/plain" }));
  const up = new Request(`http://studio.test${base}/sources`, { method: "POST", headers: { cookie, "x-studio-client": "web" }, body: form });
  expect((await call(sourcesRoute.POST, up, p)).status).toBe(201);
  expect((await call(generateRoute.POST, as(cookie, "POST", `${base}/draft/generate`, {}), p)).status).toBe(202);
  expect((await call(chapterRoute.GET, as(cookie, "GET", base), p)).body.status).toBe("draft_ready");
  const lock = await call(lockRoute.POST, as(cookie, "POST", `${base}/lock`, { holder: "tab-1" }), p);
  expect(lock.status).toBe(200);
  return { p, base, lock };
}

const linkToken = (text: string) => /token=([A-Za-z0-9_-]+)/.exec(text)?.[1] ?? "";

// ------------------------------------------------------------------ tests

describe("sign-in", () => {
  it("the config is public; routes without URL parameters work when Next passes params as undefined", async () => {
    const cfg = await configRoute.GET(anon("GET", "/v1/auth/config"), undefined as never);
    expect(await cfg.json()).toMatchObject({ production: false, passwordMinLength: 8 });
    expect((await classesRoute.GET(request("GET", "/v1/classes"), undefined as never)).status).toBe(200);
  });

  it("the studio page gets an HttpOnly, SameSite cookie and no token; cookie writes need the studio client header", async () => {
    const t = await makeUser("Mrs. Lakshmi", "lakshmi@school.example", "teacher");
    const r = await call(loginRoute.POST, anon("POST", "/v1/auth/login", { email: "  Lakshmi@School.Example ", password: PASS }, { "x-studio-client": "web" }));
    expect(r.status).toBe(200);
    expect(r.body.token).toBeUndefined();
    expect(r.body.user).toMatchObject({ id: t.id, email: "lakshmi@school.example", role: "teacher", mustChangePassword: false });
    const setCookie = r.headers.get("set-cookie") ?? "";
    expect(setCookie).toMatch(/HttpOnly/);
    expect(setCookie).toMatch(/SameSite=Lax/);
    const cookie = cookieOf(r);
    expect((await call(meRoute.GET, request("GET", "/v1/me", undefined, { cookie }, false))).status).toBe(200);
    const noHeader = await call(classesRoute.POST, request("POST", "/v1/classes", { name: "X", subject: "S", grade: 7, language: "hi" }, { cookie }, false));
    expect(noHeader.status).toBe(403);
  });

  it("apps get a bearer token; a wrong password and an unknown email get the same answer; the throttle stops guessing", async () => {
    await makeUser("Mr. Rao", "rao@school.example", "teacher");
    const token = await appLogin("rao@school.example");
    expect((await call(meRoute.GET, bearer(token, "GET", "/v1/me"))).body).toMatchObject({ name: "Mr. Rao", email: "rao@school.example" });

    const wrong = await call(loginRoute.POST, anon("POST", "/v1/auth/login", { email: "rao@school.example", password: "not the password" }));
    const unknown = await call(loginRoute.POST, anon("POST", "/v1/auth/login", { email: "nobody@school.example", password: "not the password" }));
    expect(wrong.status).toBe(401);
    expect(unknown.status).toBe(401);
    expect(unknown.body.detail).toBe(wrong.body.detail);
    expect((await call(loginRoute.POST, anon("POST", "/v1/auth/login", { email: "", password: "" }))).status).toBe(422);

    for (let i = 0; i < 8; i++) await call(loginRoute.POST, anon("POST", "/v1/auth/login", { email: "rao@school.example", password: "guess " + i }));
    const limited = await call(loginRoute.POST, anon("POST", "/v1/auth/login", { email: "rao@school.example", password: PASS }));
    expect(limited.status).toBe(429);
    expect(limited.headers.get("retry-after")).toBeTruthy();
  });

  it("guessing one account from many claimed addresses is still throttled, per account", async () => {
    await makeUser("Ms. Iyer", "iyer@school.example", "teacher");
    const from = (i: number, password: string) => anon("POST", "/v1/auth/login", { email: "IYER@school.example", password }, { "x-forwarded-for": `10.0.0.${i}` });
    for (let i = 0; i < 10; i++) expect((await call(loginRoute.POST, from(i, "guess " + i))).status).toBe(401);
    expect((await call(loginRoute.POST, from(99, PASS))).status).toBe(429);
    // Another account from the same addresses is not affected.
    await makeUser("Mr. Rao", "rao@school.example", "teacher");
    expect((await call(loginRoute.POST, anon("POST", "/v1/auth/login", { email: "rao@school.example", password: PASS }, { "x-forwarded-for": "10.0.0.98" }))).status).toBe(200);
  });

  it("logout ends the session and clears the cookie", async () => {
    const t = await teacher("Mr. Rao", "rao@school.example");
    const out = await logoutRoute.POST(as(t.cookie, "POST", "/v1/auth/logout"), ctx({}) as never);
    expect(out.status).toBe(204);
    expect(out.headers.get("set-cookie")).toMatch(/Max-Age=0/);
    expect((await call(meRoute.GET, as(t.cookie, "GET", "/v1/me"))).status).toBe(401);
  });

  it("old, cheaper password hashes still work and are upgraded at sign-in", async () => {
    process.env.SCRYPT_LOG_N = "10";
    const weak = await hashPassword(PASS);
    process.env.SCRYPT_LOG_N = "11";
    try {
      const id = newId();
      await db.insert(users).values({ id, name: "Old Account", email: "old@school.example", role: "teacher", passwordHash: weak });
      await appLogin("old@school.example");
      const [u] = await db.select().from(users).where(eq(users.id, id));
      expect(u.passwordHash?.split("$")[1]).toBe(String(2 ** 11));
      await appLogin("old@school.example");
    } finally {
      process.env.SCRYPT_LOG_N = "10";
    }
  });
});

describe("passwords", () => {
  it("rules: long enough, not common, not the email address; no composition rules", async () => {
    const make = (password: string) => call(usersRoute.POST, request("POST", "/v1/users", { email: "asha@school.example", name: "Asha", role: "teacher", password }));
    expect((await make("short")).body.errors[0]).toMatchObject({ path: "/password", message: expect.stringMatching(/at least 8/) });
    expect((await make("password123")).body.errors[0].message).toMatch(/too common/);
    expect((await make("asha1234567")).body.errors[0].message).toMatch(/email/);
    expect((await make("aaaaaaaaaaaa")).body.errors[0].message).toMatch(/repetitive/);
    expect((await make("all lower case words")).status).toBe(201);
    process.env.PASSWORD_MIN_LENGTH = "15";
    const longer = await call(usersRoute.POST, request("POST", "/v1/users", { email: "b@school.example", name: "Bee", role: "teacher", password: "only twelve!" }));
    expect(longer.body.errors[0].message).toMatch(/at least 15/);
  });

  it("a temporary password must be replaced before anything else works; the change keeps this session and ends the others", async () => {
    const made = await call(usersRoute.POST, request("POST", "/v1/users", { email: "Ravi@School.example", name: "  Ravi   Teja ", role: "teacher" }));
    expect(made.status).toBe(201);
    expect(made.body.user).toMatchObject({ email: "ravi@school.example", name: "Ravi Teja", mustChangePassword: true });
    const temp = made.body.temporaryPassword as string;
    expect(temp).toMatch(/^[a-z2-9]{4}-[a-z2-9]{4}-[a-z2-9]{4}$/);

    const cookie = await webLogin("ravi@school.example", temp);
    const other = await appLogin("ravi@school.example", temp);
    const blocked = await call(classesRoute.GET, as(cookie, "GET", "/v1/classes"));
    expect(blocked.status).toBe(403);
    expect(blocked.body.passwordChangeRequired).toBe(true);
    expect((await call(meRoute.GET, as(cookie, "GET", "/v1/me"))).body.mustChangePassword).toBe(true);

    expect((await call(mePassword.PUT, as(cookie, "PUT", "/v1/me/password", { current: "wrong", password: PASS }))).status).toBe(422);
    expect((await call(mePassword.PUT, as(cookie, "PUT", "/v1/me/password", { current: temp, password: temp }))).status).toBe(422);
    expect((await call(mePassword.PUT, as(cookie, "PUT", "/v1/me/password", { current: temp, password: PASS }))).status).toBe(204);
    expect((await call(classesRoute.GET, as(cookie, "GET", "/v1/classes"))).status).toBe(200);
    expect((await call(meRoute.GET, bearer(other, "GET", "/v1/me"))).status).toBe(401);
    await appLogin("ravi@school.example", PASS);
  });

  it("forgot password: the same 202 for known and unknown emails; one email with a single-use link; reset ends every session", async () => {
    await makeUser("Mr. Rao", "rao@school.example", "teacher");
    const session = await appLogin("rao@school.example");

    const unknown = await call(forgotRoute.POST, anon("POST", "/v1/auth/forgot", { email: "nobody@school.example" }));
    const known = await call(forgotRoute.POST, anon("POST", "/v1/auth/forgot", { email: "RAO@school.example" }));
    expect(unknown.status).toBe(202);
    expect(known.status).toBe(202);
    expect(known.body).toEqual(unknown.body);
    await vi.waitFor(() => expect(mail.sent).toHaveLength(1));
    expect(mail.sent[0].to).toBe("rao@school.example");
    expect(mail.sent[0].text).toMatch(/http:\/\/localhost:8102\/reset#token=/);
    const token = linkToken(mail.sent[0].text);
    expect(token.length).toBeGreaterThanOrEqual(40);
    const [stored] = await db.select().from(passwordResets);
    expect(stored.tokenHash).not.toBe(token); // only a hash is kept

    expect((await call(resetRoute.POST, anon("POST", "/v1/auth/reset", { token, password: "short" }))).status).toBe(422);
    expect((await call(resetRoute.POST, anon("POST", "/v1/auth/reset", { token, password: "brand new garden words" }))).status).toBe(204);
    expect((await call(meRoute.GET, bearer(session, "GET", "/v1/me"))).status).toBe(401);
    await appLogin("rao@school.example", "brand new garden words");
    expect((await call(resetRoute.POST, anon("POST", "/v1/auth/reset", { token, password: "another new password" }))).status).toBe(422);
    expect((await call(resetRoute.POST, anon("POST", "/v1/auth/reset", { token: "made-up", password: "another new password" }))).status).toBe(422);
  });

  it("reset links expire; students get a learner-app link; requests per email are limited quietly", async () => {
    await makeUser("Asha", "asha@school.example", "student");
    await call(forgotRoute.POST, anon("POST", "/v1/auth/forgot", { email: "asha@school.example" }));
    await vi.waitFor(() => expect(mail.sent).toHaveLength(1));
    expect(mail.sent[0].text).toMatch(/http:\/\/localhost:5105\/#\/reset\?token=/);
    await db.update(passwordResets).set({ expiresAt: new Date(Date.now() - 1000) });
    expect((await call(resetRoute.POST, anon("POST", "/v1/auth/reset", { token: linkToken(mail.sent[0].text), password: "brand new garden words" }))).status).toBe(422);

    for (let i = 0; i < 6; i++) expect((await call(forgotRoute.POST, anon("POST", "/v1/auth/forgot", { email: "asha@school.example" }))).status).toBe(202);
    await new Promise((r) => setTimeout(r, 100));
    expect(mail.sent.length).toBe(5); // 5 per email per 15 minutes; the rest are dropped without telling the caller
  });
});

describe("students", () => {
  it("students sign in on the app, list their classes, change their password, and nothing else", async () => {
    const lakshmi = await teacher("Mrs. Lakshmi", "lakshmi@school.example");
    const code = await newClassAs(lakshmi.cookie);
    const added = await call(membersRoute.POST, as(lakshmi.cookie, "POST", `/v1/classes/${code}/members`, { email: "asha@school.example", name: "Asha Kumar", role: "student" }), { classCode: code });
    expect(added.status).toBe(201);
    expect(added.body.member).toMatchObject({ name: "Asha Kumar", role: "student" });
    const temp = added.body.temporaryPassword as string;

    const web = await call(loginRoute.POST, anon("POST", "/v1/auth/login", { email: "asha@school.example", password: temp }, { "x-studio-client": "web" }));
    expect(web.status).toBe(403);
    const token = await appLogin("asha@school.example", temp);
    expect((await call(mePassword.PUT, bearer(token, "PUT", "/v1/me/password", { current: temp, password: PASS }))).status).toBe(204);
    const mine = await call(myClassesRoute.GET, bearer(token, "GET", "/v1/me/classes"));
    expect(mine.body).toEqual([{ classCode: code, name: "Class 7 Science", language: "hi", role: "student" }]);
    expect((await call(classesRoute.GET, bearer(token, "GET", "/v1/classes"))).status).toBe(403);
    expect((await call(classRoute.GET, bearer(token, "GET", `/v1/classes/${code}`), { classCode: code })).status).toBe(403);
    expect((await call(usersRoute.GET, bearer(token, "GET", "/v1/users"))).status).toBe(403);
  });

  it("the learner app's origin may call the account routes (CORS)", async () => {
    const pre = await myClassesRoute.OPTIONS(anon("OPTIONS", "/v1/me/classes", undefined, { origin: "http://localhost:5105" }));
    expect(pre.headers.get("access-control-allow-origin")).toBe("http://localhost:5105");
    expect(pre.headers.get("access-control-allow-headers")).toMatch(/Authorization/);
    const evil = await myClassesRoute.OPTIONS(anon("OPTIONS", "/v1/me/classes", undefined, { origin: "https://evil.example" }));
    expect(evil.headers.get("access-control-allow-origin")).toBeNull();
  });
});

describe("roles and classes", () => {
  it("a teacher sees only their classes; reviewers read but cannot change; non-members get 404", async () => {
    const lakshmi = await teacher("Mrs. Lakshmi", "lakshmi@school.example");
    const rao = await teacher("Mr. Rao", "rao@school.example");
    const code = await newClassAs(lakshmi.cookie);
    await newClassAs(rao.cookie);
    const mine = await call(classesRoute.GET, as(lakshmi.cookie, "GET", "/v1/classes"));
    expect(mine.body.map((c: { classCode: string }) => c.classCode)).toEqual([code]);
    expect((await call(classRoute.GET, as(rao.cookie, "GET", `/v1/classes/${code}`), { classCode: code })).status).toBe(404);
    expect((await call(classesRoute.GET, request("GET", "/v1/classes"))).body).toHaveLength(2); // the admin sees all

    const asha = await makeUser("Asha Reviewer", "asha.r@school.example", "reviewer");
    expect((await call(membersRoute.POST, as(lakshmi.cookie, "POST", `/v1/classes/${code}/members`, { email: asha.email, role: "reviewer" }), { classCode: code })).status).toBe(201);
    const ashaCookie = await webLogin(asha.email);
    expect((await call(classRoute.GET, as(ashaCookie, "GET", `/v1/classes/${code}`), { classCode: code })).status).toBe(200);
    expect((await call(chaptersRoute.POST, as(ashaCookie, "POST", `/v1/classes/${code}/chapters`, { chapterId: CH, title: "T" }), { classCode: code })).status).toBe(403);
    expect((await call(classesRoute.POST, as(ashaCookie, "POST", "/v1/classes", { name: "X", subject: "S", grade: 7, language: "hi" }))).status).toBe(403);
    expect((await call(membersRoute.POST, as(rao.cookie, "POST", `/v1/classes/${code}/members`, { email: "x@school.example", role: "student", name: "Xavier" }), { classCode: code })).status).toBe(404);
  });

  it("the overview holds only a person's own classes, counts each student once, and is closed to students", async () => {
    const lakshmi = await teacher("Mrs. Lakshmi", "lakshmi@school.example");
    const rao = await teacher("Mr. Rao", "rao@school.example");
    const science = await newClassAs(lakshmi.cookie);
    const second = await newClassAs(lakshmi.cookie);
    await newClassAs(rao.cookie);
    await approvedChapterAs(lakshmi.cookie, science);
    const kid = await makeUser("Kid One", "kid@school.example", "student");
    for (const code of [science, second]) {
      expect((await call(membersRoute.POST, as(lakshmi.cookie, "POST", `/v1/classes/${code}/members`, { email: kid.email, role: "student" }), { classCode: code })).status).toBe(201);
    }
    expect((await call(membersRoute.POST, as(lakshmi.cookie, "POST", `/v1/classes/${science}/members`, { email: rao.email, role: "reviewer" }), { classCode: science })).status).toBe(201);

    const mine = await call(overviewRoute.GET, as(lakshmi.cookie, "GET", "/v1/overview"));
    expect(mine.status).toBe(200);
    expect(openapiErrors("Overview", mine.body)).toEqual([]);
    expect(mine.body.classes.map((c: { classCode: string }) => c.classCode).sort()).toEqual([science, second].sort());
    expect(mine.body).toMatchObject({ students: 1, newStudents: 1, collaborators: 1 });
    expect(mine.body.chapters).toEqual([expect.objectContaining({ classCode: science, chapterId: CH, status: "in_review" })]);
    expect(mine.body.classes.find((c: { classCode: string }) => c.classCode === science).counts).toMatchObject({ chapters: 1, review: 1, published: 0 });
    expect(mine.body.activity.length).toBeGreaterThan(0);

    // A reviewer sees the class and its chapters, but not its activity log.
    const reviewing = await call(overviewRoute.GET, as(rao.cookie, "GET", "/v1/overview"));
    expect(reviewing.body.chapters).toHaveLength(1);
    expect(reviewing.body.activity.every((a: { classCode?: string }) => a.classCode !== science)).toBe(true);

    const token = await appLogin(kid.email);
    expect((await call(overviewRoute.GET, bearer(token, "GET", "/v1/overview"))).status).toBe(403);
  });

  it("counts the students of a grade and section once on each of its subjects", async () => {
    const lakshmi = await teacher("Mrs. Lakshmi", "lakshmi@school.example");
    const make = async (subject: string, section: string) => (await call(classesRoute.POST,
      as(lakshmi.cookie, "POST", "/v1/classes", { name: `Class 7 ${section} ${subject}`, subject, grade: 7, section, language: "hi" }))).body.classCode as string;
    const science = await make("Science", "A");
    // A textbook of three chapters with one added, and one chapter of its own: four chapters to come.
    const book = (await call(textbooksRoute.POST, as(lakshmi.cookie, "POST", `/v1/classes/${science}/textbooks`, { title: "Curiosity", chapters: ["One", "Two", "Three"] }), { classCode: science })).body;
    for (const [chapterId, textbook] of [["two", { id: book.id, number: 2 }], ["extra", undefined]] as const) {
      expect((await call(chaptersRoute.POST, as(lakshmi.cookie, "POST", `/v1/classes/${science}/chapters`, { chapterId, title: chapterId, ...(textbook ? { textbook } : {}) }), { classCode: science })).status).toBe(201);
    }
    const maths = await make("Mathematics", "a"); // the same section, however it was typed
    const other = await make("Science", "B");
    const add = async (code: string, email: string) => expect((await call(membersRoute.POST,
      as(lakshmi.cookie, "POST", `/v1/classes/${code}/members`, { email, role: "student", name: email.split("@")[0] }), { classCode: code })).status).toBe(201);
    await add(science, "one@school.example");
    await add(maths, "one@school.example");
    await add(maths, "two@school.example");

    const r = await call(overviewRoute.GET, as(lakshmi.cookie, "GET", "/v1/overview"));
    expect(openapiErrors("Overview", r.body)).toEqual([]);
    const counts = Object.fromEntries(r.body.classes.map((c: { classCode: string; counts: { students: number; sectionStudents: number } }) => [c.classCode, [c.counts.students, c.counts.sectionStudents]]));
    expect(counts).toEqual({ [science]: [1, 2], [maths]: [2, 2], [other]: [0, 0] });
    expect(r.body.classes.find((c: { classCode: string }) => c.classCode === science).counts).toMatchObject({ chapters: 2, planned: 4 });
  });

  it("members: add by email; teachers create students but not staff; account and class roles must match; a class keeps a teacher", async () => {
    const lakshmi = await teacher("Mrs. Lakshmi", "lakshmi@school.example");
    const rao = await makeUser("Mr. Rao", "rao@school.example", "teacher");
    const code = await newClassAs(lakshmi.cookie);
    const p = { classCode: code };
    const add = (body: unknown) => call(membersRoute.POST, as(lakshmi.cookie, "POST", `/v1/classes/${code}/members`, body), p);

    expect((await add({ email: "RAO@school.example", role: "reviewer" })).body.member).toMatchObject({ name: "Mr. Rao", email: "rao@school.example", role: "reviewer" });
    expect((await add({ email: "new.teacher@school.example", role: "teacher", name: "New Teacher" })).body.errors[0]).toMatchObject({ path: "/email" });
    expect((await add({ email: "kid@school.example", role: "student" })).body.errors[0]).toMatchObject({ path: "/name" });
    expect((await add({ email: "kid@school.example", role: "student", name: "Kid One" })).status).toBe(201);
    expect((await add({ email: "kid@school.example", role: "teacher" })).status).toBe(422);
    expect((await add({ email: "rao@school.example", role: "student" })).status).toBe(422);

    const list = await call(membersRoute.GET, as(lakshmi.cookie, "GET", `/v1/classes/${code}/members`), p);
    expect(list.body.map((m: { name: string; role: string }) => `${m.role}:${m.name}`)).toEqual(["reviewer:Mr. Rao", "student:Kid One", "teacher:Mrs. Lakshmi"]);
    const last = await call(memberRoute.DELETE, as(lakshmi.cookie, "DELETE", `/v1/classes/${code}/members/${lakshmi.id}`), { ...p, userId: lakshmi.id });
    expect(last.status).toBe(409);
    expect((await call(memberRoute.DELETE, as(lakshmi.cookie, "DELETE", `/v1/classes/${code}/members/${rao.id}`), { ...p, userId: rao.id })).status).toBe(204);
  });
});

describe("admin", () => {
  it("only admins manage accounts; the list shows classes and the last sign-in", async () => {
    const lakshmi = await teacher("Mrs. Lakshmi", "lakshmi@school.example");
    const code = await newClassAs(lakshmi.cookie);
    expect((await call(usersRoute.GET, as(lakshmi.cookie, "GET", "/v1/users"))).status).toBe(403);
    expect((await call(usersRoute.POST, as(lakshmi.cookie, "POST", "/v1/users", { email: "x@school.example", name: "Xavier", role: "admin" }))).status).toBe(403);

    const people = (await call(usersRoute.GET, request("GET", "/v1/users"))).body as { email: string; lastSignInAt?: string; classes: { classCode: string }[] }[];
    const l = people.find((u) => u.email === "lakshmi@school.example")!;
    expect(l.lastSignInAt).toBeTruthy();
    expect(l.classes).toEqual([{ classCode: code, role: "teacher" }]);
    expect(people.find((u) => u.email === ADMIN.email)?.lastSignInAt).toBeUndefined();
    const dup = await call(usersRoute.POST, request("POST", "/v1/users", { email: "Lakshmi@school.example", name: "Again", role: "teacher" }));
    expect(dup.body.errors[0]).toMatchObject({ path: "/email", message: "is taken" });
  });

  it("disabling signs a person out at once; the last admin and your own account are protected", async () => {
    const rao = await teacher("Mr. Rao", "rao@school.example");
    const token = await appLogin("rao@school.example");
    expect((await call(userRoute.PATCH, request("PATCH", `/v1/users/${ADMIN.id}`, { disabled: true }), { id: ADMIN.id })).status).toBe(409);
    expect((await call(userRoute.PATCH, request("PATCH", `/v1/users/${ADMIN.id}`, { role: "teacher" }), { id: ADMIN.id })).status).toBe(409);
    const off = await call(userRoute.PATCH, request("PATCH", `/v1/users/${rao.id}`, { disabled: true }), { id: rao.id });
    expect(off.body).toMatchObject({ disabled: true });
    expect((await call(meRoute.GET, as(rao.cookie, "GET", "/v1/me"))).status).toBe(401);
    expect((await call(meRoute.GET, bearer(token, "GET", "/v1/me"))).status).toBe(401);
    expect((await call(loginRoute.POST, anon("POST", "/v1/auth/login", { email: rao.email, password: PASS }))).status).toBe(401);
    await call(userRoute.PATCH, request("PATCH", `/v1/users/${rao.id}`, { disabled: false, name: "Mr. R. Rao", email: "r.rao@school.example" }), { id: rao.id });
    await appLogin("r.rao@school.example");
  });

  it("helps someone who cannot sign in: a temporary password, or an emailed reset link", async () => {
    const rao = await teacher("Mr. Rao", "rao@school.example");
    const temp = await call(userPassword.POST, request("POST", `/v1/users/${rao.id}/password`, { mode: "temporary" }), { id: rao.id });
    expect(temp.body.temporaryPassword).toBeTruthy();
    expect((await call(meRoute.GET, as(rao.cookie, "GET", "/v1/me"))).status).toBe(401);
    expect((await call(loginRoute.POST, anon("POST", "/v1/auth/login", { email: rao.email, password: temp.body.temporaryPassword }))).body.user.mustChangePassword).toBe(true);

    const emailed = await call(userPassword.POST, request("POST", `/v1/users/${rao.id}/password`, { mode: "email" }), { id: rao.id });
    expect(emailed.body).toEqual({ email: "sent" });
    expect(mail.sent.at(-1)?.text).toMatch(/school admin sent you a link/);
  });

  it("the first admin comes from ADMIN_EMAIL / ADMIN_PASSWORD; production refuses the local default and weak passwords", async () => {
    await db.execute(sql`TRUNCATE studio_users, studio_sessions CASCADE`);
    process.env.STUDIO_MODE = "production";
    expect((await ensureAdmin()).problem).toMatch(/ADMIN_EMAIL/);
    process.env.ADMIN_EMAIL = "head@school.example";
    process.env.ADMIN_PASSWORD = LOCAL_ADMIN.password;
    expect((await ensureAdmin()).problem).toMatch(/local default/);
    process.env.ADMIN_PASSWORD = "password123";
    expect((await ensureAdmin()).problem).toMatch(/too weak/);
    process.env.ADMIN_PASSWORD = "a long and private admin phrase";
    expect(await ensureAdmin()).toEqual({ created: true, email: "head@school.example" });
    expect((await ensureAdmin()).created).toBe(false);
    const r = await call(loginRoute.POST, anon("POST", "/v1/auth/login", { email: "head@school.example", password: "a long and private admin phrase" }));
    expect(r.body.user).toMatchObject({ role: "admin", mustChangePassword: true });

    await db.execute(sql`TRUNCATE studio_users, studio_sessions CASCADE`);
    delete process.env.STUDIO_MODE;
    delete process.env.ADMIN_EMAIL;
    delete process.env.ADMIN_PASSWORD;
    expect(await ensureAdmin()).toEqual({ created: true, email: LOCAL_ADMIN.email });
    expect((await call(loginRoute.POST, anon("POST", "/v1/auth/login", { email: LOCAL_ADMIN.email, password: LOCAL_ADMIN.password }))).body.user.mustChangePassword).toBe(false);
  });

  it("an admin carried over from the passkey version (no password, placeholder email) does not block the new admin", async () => {
    await db.execute(sql`TRUNCATE studio_users, studio_sessions CASCADE`);
    await db.insert(users).values({ id: "old-admin", name: "Old Admin", email: "old-admin@change-me.invalid", role: "admin", passwordHash: null });
    expect(await ensureAdmin()).toEqual({ created: true, email: LOCAL_ADMIN.email });
    const admin = await call(loginRoute.POST, anon("POST", "/v1/auth/login", { email: LOCAL_ADMIN.email, password: LOCAL_ADMIN.password }));
    expect(admin.status).toBe(200);
    // The old account cannot sign in until an admin gives it an email address and a temporary password.
    expect((await call(loginRoute.POST, anon("POST", "/v1/auth/login", { email: "old-admin@change-me.invalid", password: "anything at all" }))).status).toBe(401);
  });
});

describe("locks and approval", () => {
  it("the lock shows who holds it, a reviewer cannot edit, and approval uses the signed-in name", async () => {
    const lakshmi = await teacher("Mrs. Lakshmi", "lakshmi@school.example");
    const code = await newClassAs(lakshmi.cookie);
    const rao = await teacher("Mr. Rao", "rao@school.example");
    const asha = await makeUser("Asha Reviewer", "asha.r@school.example", "reviewer");
    for (const [email, role] of [[rao.email, "teacher"], [asha.email, "reviewer"]]) {
      expect((await call(membersRoute.POST, as(lakshmi.cookie, "POST", `/v1/classes/${code}/members`, { email, role }), { classCode: code })).status).toBe(201);
    }
    const ashaCookie = await webLogin(asha.email);
    const { p, base, lock } = await approvedChapterAs(lakshmi.cookie, code);
    expect(lock.body.holderName).toBe("Mrs. Lakshmi");
    const steal = await call(lockRoute.POST, as(rao.cookie, "POST", `${base}/lock`, { holder: "tab-2" }), p);
    expect(steal.status).toBe(423);
    expect(steal.body.detail).toMatch(/^Mrs\. Lakshmi has/);
    expect((await call(chapterRoute.GET, as(ashaCookie, "GET", base), p)).body.lock.holderName).toBe("Mrs. Lakshmi");
    expect((await call(draftRoute.PUT, as(ashaCookie, "PUT", `${base}/draft`, {}, { "If-Match": '"1"', "X-Lock-Holder": "tab-1" }), p)).status).toBe(403);

    const ok = await call(approveRoute.POST, as(lakshmi.cookie, "POST", `${base}/approve`, { approvedBy: "someone else" }), p);
    expect(ok.status).toBe(200);
    expect(ok.body.review).toMatchObject({ status: "approved", approvedBy: "Mrs. Lakshmi" });
  });

  it("a draft approved before the second-reviewer step was removed loses that field when read", async () => {
    const lakshmi = await teacher("Mrs. Lakshmi", "lakshmi@school.example");
    const code = await newClassAs(lakshmi.cookie);
    const { p, base } = await approvedChapterAs(lakshmi.cookie, code);
    expect((await call(approveRoute.POST, as(lakshmi.cookie, "POST", `${base}/approve`, {}), p)).status).toBe(200);
    const [row] = await db.select().from(drafts).where(eq(drafts.classCode, code)).orderBy(desc(drafts.revision)).limit(1);
    await db.update(drafts).set({ body: { ...row.body, review: { ...(row.body.review as object), secondReviewer: "Mr. Rao" } } }).where(and(eq(drafts.classCode, code), eq(drafts.revision, row.revision)));
    const read = await call(draftRoute.GET, as(lakshmi.cookie, "GET", `${base}/draft`), p);
    expect(read.status).toBe(200);
    expect(read.body.review.secondReviewer).toBeUndefined();
    expect(read.body.review.approvedBy).toBe("Mrs. Lakshmi");
  });

  it("restart goes back to the Sources step, then drafts again as a new job; not for reviewers or past another editor", async () => {
    const lakshmi = await teacher("Mrs. Lakshmi", "lakshmi@school.example");
    const code = await newClassAs(lakshmi.cookie);
    const rao = await teacher("Mr. Rao", "rao@school.example");
    const asha = await makeUser("Asha Reviewer", "asha.r@school.example", "reviewer");
    for (const [email, role] of [[rao.email, "teacher"], [asha.email, "reviewer"]]) {
      expect((await call(membersRoute.POST, as(lakshmi.cookie, "POST", `/v1/classes/${code}/members`, { email, role }), { classCode: code })).status).toBe(201);
    }
    const ashaCookie = await webLogin(asha.email);
    const { p, base } = await approvedChapterAs(lakshmi.cookie, code);
    const before = (await call(chapterRoute.GET, as(lakshmi.cookie, "GET", base), p)).body;
    const restart = (cookie: string) => call(restartRoute.POST, as(cookie, "POST", `${base}/restart`), p);

    expect((await restart(ashaCookie)).status).toBe(403);
    expect((await restart(rao.cookie)).status).toBe(423);

    const restarted = await restart(lakshmi.cookie);
    expect(restarted.status, JSON.stringify(restarted.body)).toBe(200);
    expect(openapiErrors("ChapterProject", restarted.body)).toEqual([]);
    expect(restarted.body).toMatchObject({ status: "sources_added", sourceIds: before.sourceIds });
    expect(restarted.body.job).toBeUndefined();
    expect(restarted.body.lock).toBeUndefined();
    expect((await restart(lakshmi.cookie)).status).toBe(409);

    expect((await call(generateRoute.POST, as(lakshmi.cookie, "POST", `${base}/draft/generate`, {}), p)).status).toBe(202);
    const after = (await call(chapterRoute.GET, as(lakshmi.cookie, "GET", base), p)).body;
    expect(after.status).toBe("draft_ready");
    expect(after.job.jobId).not.toBe(before.job.jobId);
    expect(after.draftRevision).toBe(before.draftRevision + 1);
  });

  it("uploaded files and their pages: only for members of that class, only that chapter's files", async () => {
    const lakshmi = await teacher("Mrs. Lakshmi", "lakshmi@school.example");
    const rao = await teacher("Mr. Rao", "rao@school.example");
    const code = await newClassAs(lakshmi.cookie);
    const { p, base } = await approvedChapterAs(lakshmi.cookie, code);
    const list = await call(sourcesRoute.GET, as(lakshmi.cookie, "GET", `${base}/sources`), p);
    expect(list.status).toBe(200);
    expect(list.body).toEqual([expect.objectContaining({ latest: true, filename: "chapter.pdf", pages: 3, kind: "pdf" })]);
    expect(openapiErrors("SourceView", list.body[0])).toEqual([]);

    const sourceId = list.body[0].sourceId as string;
    const at = (page: string, id = sourceId) => ({ ...p, sourceId: id, page });
    const picture = await pageRoute.GET(as(lakshmi.cookie, "GET", `${base}/sources/${sourceId}/pages/1`), ctx(at("1")) as never);
    expect(picture.status).toBe(200);
    expect(picture.headers.get("content-type")).toBe("image/jpeg");
    const layout = await call(layoutRoute.GET, as(lakshmi.cookie, "GET", `${base}/x`), at("2"));
    expect(layout.body).toMatchObject({ page: 2, blocks: [{ kind: "text" }] });

    expect((await call(layoutRoute.GET, as(lakshmi.cookie, "GET", `${base}/x`), at("9"))).status).toBe(404);
    expect((await call(layoutRoute.GET, as(lakshmi.cookie, "GET", `${base}/x`), at("0"))).status).toBe(404);
    expect((await call(layoutRoute.GET, as(lakshmi.cookie, "GET", `${base}/x`), at("1", "src-999"))).status).toBe(404);
    expect((await call(sourcesRoute.GET, as(rao.cookie, "GET", `${base}/sources`), p)).status).toBe(404);
    expect((await call(layoutRoute.GET, as(rao.cookie, "GET", `${base}/x`), at("1"))).status).toBe(404);
  });

  it("figure pictures: only for members of that class, only that chapter's drafts", async () => {
    const lakshmi = await teacher("Mrs. Lakshmi", "lakshmi@school.example");
    const rao = await teacher("Mr. Rao", "rao@school.example");
    const code = await newClassAs(lakshmi.cookie);
    const { p, base } = await approvedChapterAs(lakshmi.cookie, code);
    const get = (cookie: string, draftId: string, figureId: string) =>
      figureRoute.GET(as(cookie, "GET", `${base}/figures/${draftId}/${figureId}`), ctx({ ...p, draftId, figureId }) as never);

    const picture = await get(lakshmi.cookie, "how-plants-make-food-d1", "figure-1");
    expect(picture.status).toBe(200);
    expect(picture.headers.get("content-type")).toBe("image/png");
    expect((await get(lakshmi.cookie, "how-plants-make-food-d1", "figure-9")).status).toBe(404);
    expect((await get(lakshmi.cookie, "some-other-draft", "figure-1")).status).toBe(404);
    expect((await get(rao.cookie, "how-plants-make-food-d1", "figure-1")).status).toBe(404);
  });

  it("the activity log records who did what, filters by class, and exports safe CSV", async () => {
    const lakshmi = await makeUser("=Mrs. Lakshmi", "lakshmi@school.example", "teacher");
    const cookie = await webLogin(lakshmi.email);
    const code = await newClassAs(cookie);
    const asha = await makeUser("Asha Reviewer", "asha.r@school.example", "reviewer");
    await call(membersRoute.POST, as(cookie, "POST", `/v1/classes/${code}/members`, { email: asha.email, role: "reviewer" }), { classCode: code });
    const ashaCookie = await webLogin(asha.email);
    const { p, base } = await approvedChapterAs(cookie, code);
    await call(approveRoute.POST, as(cookie, "POST", `${base}/approve`, {}), p);

    const log = await call(classAudit.GET, as(cookie, "GET", `/v1/classes/${code}/audit`), { classCode: code });
    const actions = log.body.map((e: { action: string; userName: string }) => `${e.userName}:${e.action}`).reverse();
    expect(actions).toEqual([
      "=Mrs. Lakshmi:class_created", "=Mrs. Lakshmi:member_added", "=Mrs. Lakshmi:chapter_created",
      "=Mrs. Lakshmi:source_uploaded", "=Mrs. Lakshmi:draft_generated", "=Mrs. Lakshmi:approved",
    ]);
    expect((await call(classAudit.GET, as(ashaCookie, "GET", `/v1/classes/${code}/audit`), { classCode: code })).status).toBe(403);
    const csv = await classAudit.GET(as(cookie, "GET", `/v1/classes/${code}/audit?format=csv`), ctx({ classCode: code }) as never);
    expect(csv.headers.get("content-type")).toMatch(/text\/csv/);
    const text = await csv.text();
    expect(text.split("\r\n")[0]).toBe("at,person,action,classCode,chapterId,detail");
    expect(text).toContain(`"'=Mrs. Lakshmi"`);
    expect(text).not.toMatch(/,"=Mrs/);
    expect((await call(allAudit.GET, as(cookie, "GET", "/v1/audit"))).status).toBe(403);
    const all = (await call(allAudit.GET, request("GET", "/v1/audit"))).body as { action: string }[];
    expect(all.filter((e) => e.action === "sign_in").length).toBeGreaterThanOrEqual(2);
  });
});

describe("glossary commons permissions", () => {
  beforeEach(async () => {
    await db.delete(commonsSaves);
    await db.delete(commonsTerms);
  });

  it("only a teacher of the class shares its terms; colleagues read them; only the sharer or an admin withdraws", async () => {
    const one = await teacher("Asha Rao", "asha@school.example");
    const two = await teacher("Vikram Das", "vikram@school.example");
    const code = await newClassAs(one.cookie);
    await approvedChapterAs(one.cookie, code);

    const mine = await call(commonsRoute.GET, as(one.cookie, "GET", "/v1/commons"));
    expect(mine.status).toBe(200);
    const pick = { classCode: code, chapterId: CH, termId: mine.body.shareable[0].termId };
    const theirs = await call(commonsRoute.GET, as(two.cookie, "GET", "/v1/commons"));
    expect(theirs.body.chapters).toEqual([]);
    expect(theirs.body.shareable).toEqual([]);

    expect((await call(commonsTermsRoute.POST, as(two.cookie, "POST", "/v1/commons/terms", { items: [pick] }))).status).toBe(404);
    expect((await call(commonsTermsRoute.POST, as(one.cookie, "POST", "/v1/commons/terms", { items: [pick] }))).status).toBe(201);

    const seen = await call(commonsRoute.GET, as(two.cookie, "GET", "/v1/commons"));
    expect(seen.body.terms).toHaveLength(1);
    expect(seen.body.terms[0]).toMatchObject({ sharedBy: "Asha Rao", mine: false });
    const id = { id: seen.body.terms[0].id as string };
    expect((await call(commonsVerifiedRoute.PUT, as(two.cookie, "PUT", `/v1/commons/terms/${id.id}/verified`, { verified: true }), id)).status).toBe(403);
    expect((await call(commonsTermRoute.DELETE, as(two.cookie, "DELETE", `/v1/commons/terms/${id.id}`), id)).status).toBe(404);
    expect((await call(commonsTermRoute.DELETE, as(one.cookie, "DELETE", `/v1/commons/terms/${id.id}`), id)).status).toBe(204);
  });

  it("students cannot read it, and an unverified sign-up cannot either", async () => {
    await makeUser("Meena", "meena@school.example", "student");
    const token = await appLogin("meena@school.example");
    expect((await call(commonsRoute.GET, bearer(token, "GET", "/v1/commons"))).status).toBe(403);
    const t = await teacher("New Person", "new@school.example");
    await db.update(users).set({ approved: false }).where(eq(users.id, t.id));
    expect((await call(commonsRoute.GET, as(t.cookie, "GET", "/v1/commons"))).status).toBe(403);
  });

  it("deleting an account keeps the terms it shared, without the name, and drops its bookmarks", async () => {
    const u = await teacher("Leaving Teacher", "leaving@school.example");
    await db.insert(commonsTerms).values({ id: "t1", key: "k1", language: "hi", en: "cell", localized: "कोशिका", definition: "d", subject: "Science", grade: 8, userId: u.id, userName: "Leaving Teacher" });
    await db.insert(commonsSaves).values({ userId: u.id, termId: "t1" });
    expect((await call(meRoute.DELETE, as(u.cookie, "DELETE", "/v1/me", { password: PASS }))).status).toBe(204);
    expect(await db.select().from(commonsSaves)).toEqual([]);
    const [row] = await db.select().from(commonsTerms);
    expect(row).toMatchObject({ userId: "deleted", userName: "Deleted account" });
  });
});

describe("contract", () => {
  it("account responses match studio-api.yaml", async () => {
    const ok = (component: string, data: unknown) => expect(openapiErrors(component, data), component).toEqual([]);
    const lakshmi = await teacher("Mrs. Lakshmi", "lakshmi@school.example");
    const code = await newClassAs(lakshmi.cookie);
    ok("LoginResponse", (await call(loginRoute.POST, anon("POST", "/v1/auth/login", { email: lakshmi.email, password: PASS }, { "x-studio-client": "web" }))).body);
    ok("LoginResponse", (await call(loginRoute.POST, anon("POST", "/v1/auth/login", { email: lakshmi.email, password: PASS }))).body);
    ok("AuthConfig", (await call(configRoute.GET, anon("GET", "/v1/auth/config"))).body);
    ok("Me", (await call(meRoute.GET, as(lakshmi.cookie, "GET", "/v1/me"))).body);
    for (const c of (await call(myClassesRoute.GET, as(lakshmi.cookie, "GET", "/v1/me/classes"))).body) ok("MyClass", c);
    for (const u of (await call(usersRoute.GET, request("GET", "/v1/users"))).body) ok("UserListItem", u);
    ok("CreatedUser", (await call(usersRoute.POST, request("POST", "/v1/users", { email: "n@school.example", name: "New One", role: "student" }))).body);
    const added = await call(membersRoute.POST, as(lakshmi.cookie, "POST", `/v1/classes/${code}/members`, { email: "kid@school.example", name: "Kid", role: "student" }), { classCode: code });
    ok("AddedMember", added.body);
    for (const m of (await call(membersRoute.GET, as(lakshmi.cookie, "GET", `/v1/classes/${code}/members`), { classCode: code })).body) ok("Member", m);
    ok("AdminPasswordResult", (await call(userPassword.POST, request("POST", `/v1/users/${added.body.member.userId}/password`, { mode: "temporary" }), { id: added.body.member.userId })).body);
    ok("ForgotAccepted", (await call(forgotRoute.POST, anon("POST", "/v1/auth/forgot", { email: "kid@school.example" }))).body);
    for (const e of (await call(classAudit.GET, as(lakshmi.cookie, "GET", `/v1/classes/${code}/audit`), { classCode: code })).body) ok("AuditEntry", e);
  });
});

// ------------------------------------------------------------------ deleting my own account

describe("deleting my own account", () => {
  async function classWith(t: Awaited<ReturnType<typeof teacher>>) {
    const code = await newClassAs(t.cookie);
    return code;
  }

  it("needs the right password, then removes the person, their sessions and their name from the activity log", async () => {
    const t = await teacher("Priya Menon", "priya@school.example");
    const code = await classWith(t);
    const s = await makeUser("Asha Rao", "asha@school.example", "student");
    expect((await call(membersRoute.POST, as(t.cookie, "POST", `/v1/classes/${code}/members`, { email: s.email, role: "student" }), { classCode: code })).status).toBe(201);
    const token = await appLogin(s.email);

    const wrong = await call(meRoute.DELETE, bearer(token, "DELETE", "/v1/me", { password: "not the password" }));
    expect(wrong.status).toBe(422);
    expect((await db.select().from(users).where(eq(users.id, s.id))).length).toBe(1);

    expect((await call(meRoute.DELETE, bearer(token, "DELETE", "/v1/me", { password: PASS }))).status).toBe(204);
    expect(await db.select().from(users).where(eq(users.id, s.id))).toHaveLength(0);
    expect(await db.select().from(sessions).where(eq(sessions.userId, s.id))).toHaveLength(0);
    expect(await db.select().from(classMembers).where(eq(classMembers.userId, s.id))).toHaveLength(0);
    expect((await call(meRoute.GET, bearer(token, "GET", "/v1/me"))).status).toBe(401);
    // They cannot sign in again, and the teacher's list no longer shows them.
    expect((await call(loginRoute.POST, anon("POST", "/v1/auth/login", { email: s.email, password: PASS }))).status).toBe(401);
    const list = await call(membersRoute.GET, as(t.cookie, "GET", `/v1/classes/${code}/members`), { classCode: code });
    expect(list.body.map((m: { email: string }) => m.email)).not.toContain(s.email);
    const rows = await db.select().from(audit);
    expect(JSON.stringify(rows)).not.toContain("Asha Rao");
    expect(rows.some((r) => r.action === "account_deleted" && r.userName === "Deleted account")).toBe(true);
    expect(JSON.stringify(rows.filter((r) => r.action === "account_deleted"))).not.toContain(s.email);
  });

  it("keeps the person's earlier actions on the log, without their name", async () => {
    const t = await teacher("Priya Menon", "priya@school.example");
    const other = await teacher("Ravi Shah", "ravi@school.example");
    const code = await classWith(t);
    expect((await call(membersRoute.POST, as(t.cookie, "POST", `/v1/classes/${code}/members`, { email: other.email, role: "teacher" }), { classCode: code })).status).toBe(201);
    expect((await call(meRoute.DELETE, as(t.cookie, "DELETE", "/v1/me", { password: PASS }))).status).toBe(204);
    const rows = await db.select().from(audit);
    expect(rows.some((r) => r.action === "class_created" && r.userName === "Deleted account")).toBe(true);
    expect(JSON.stringify(rows)).not.toContain("Priya Menon");
  });

  it("refuses the only teacher of a class and the only admin", async () => {
    const t = await teacher("Priya Menon", "priya@school.example");
    await classWith(t);
    const r = await call(meRoute.DELETE, as(t.cookie, "DELETE", "/v1/me", { password: PASS }));
    expect(r.status).toBe(409);
    expect(JSON.stringify(r.body)).toContain("only teacher");
    expect((await db.select().from(users).where(eq(users.id, t.id))).length).toBe(1);

    const adminCookie = await webLogin(ADMIN.email, ADMIN.password);
    const a = await call(meRoute.DELETE, as(adminCookie, "DELETE", "/v1/me", { password: ADMIN.password }));
    expect(a.status).toBe(409);
  });

  it("asks a Google-only account to type its email", async () => {
    const id = newId();
    await db.insert(users).values({ id, name: "Gita Nair", email: "gita@school.example", role: "student", passwordHash: null });
    const { token } = await newSession(id, "app");
    expect((await call(meRoute.DELETE, bearer(token, "DELETE", "/v1/me", { confirmEmail: "someone@else.example" }))).status).toBe(422);
    expect((await call(meRoute.DELETE, bearer(token, "DELETE", "/v1/me", { confirmEmail: " GITA@school.example " }))).status).toBe(204);
    expect(await db.select().from(users).where(eq(users.id, id))).toHaveLength(0);
  });

  it("lets a teacher download the class list, and nobody else", async () => {
    const t = await teacher("Priya Menon", "priya@school.example");
    const code = await classWith(t);
    const s = await makeUser("Asha Rao", "asha@school.example", "student");
    await call(membersRoute.POST, as(t.cookie, "POST", `/v1/classes/${code}/members`, { email: s.email, role: "student" }), { classCode: code });
    const res = await membersRoute.GET(as(t.cookie, "GET", `/v1/classes/${code}/members?format=csv`), ctx({ classCode: code }) as never);
    expect(res.status).toBe(200);
    expect(res.headers.get("content-type")).toContain("text/csv");
    const text = await res.text();
    expect(text).toContain("Asha Rao");
    expect(text).toContain("asha@school.example");
    expect((await db.select().from(audit)).some((r) => r.action === "roster_exported")).toBe(true);

    const token = await appLogin(s.email);
    const denied = await membersRoute.GET(bearer(token, "GET", `/v1/classes/${code}/members?format=csv`), ctx({ classCode: code }) as never);
    expect(denied.status).toBe(403);
  });
});

// ------------------------------------------------------------------ an admin deleting someone else

describe("an admin deleting an account", () => {
  const remove = (cookie: string, id: string, body: unknown) => call(userRoute.DELETE, as(cookie, "DELETE", `/v1/users/${id}`, body), { id });
  const left = (id: string) => db.select().from(users).where(eq(users.id, id));

  it("needs the person's email typed, then removes the account, its sessions and its name", async () => {
    const t = await teacher("Priya Menon", "priya@school.example");
    const code = await newClassAs(t.cookie);
    const s = await makeUser("Asha Rao", "asha@school.example", "student");
    expect((await call(membersRoute.POST, as(t.cookie, "POST", `/v1/classes/${code}/members`, { email: s.email, role: "student" }), { classCode: code })).status).toBe(201);
    const token = await appLogin(s.email);
    const admin = await webLogin(ADMIN.email, ADMIN.password);

    expect((await remove(admin, s.id, {})).status).toBe(422);
    expect((await remove(admin, s.id, { confirmEmail: t.email })).status).toBe(422);
    expect(await left(s.id)).toHaveLength(1);

    expect((await remove(admin, s.id, { confirmEmail: " ASHA@school.example " })).status).toBe(204);
    expect(await left(s.id)).toHaveLength(0);
    expect(await db.select().from(classMembers).where(eq(classMembers.userId, s.id))).toHaveLength(0);
    expect((await call(meRoute.GET, bearer(token, "GET", "/v1/me"))).status).toBe(401);
    expect(JSON.stringify(await db.select().from(audit))).not.toContain("Asha Rao");
    expect((await remove(admin, s.id, { confirmEmail: s.email })).status).toBe(404);
  });

  it("is closed to teachers, and keeps a class with a teacher and the admin's own account", async () => {
    const t = await teacher("Priya Menon", "priya@school.example");
    await newClassAs(t.cookie);
    const other = await teacher("Ravi Shah", "ravi@school.example");
    expect((await remove(other.cookie, t.id, { confirmEmail: t.email })).status).toBe(403);

    const admin = await webLogin(ADMIN.email, ADMIN.password);
    const only = await remove(admin, t.id, { confirmEmail: t.email });
    expect(only.status).toBe(409);
    expect(JSON.stringify(only.body)).toContain("only teacher");
    expect(await left(t.id)).toHaveLength(1);

    const me = (await call(meRoute.GET, as(admin, "GET", "/v1/me"))).body;
    expect((await remove(admin, me.id, { confirmEmail: ADMIN.email })).status).toBe(409);
  });
});

// ------------------------------------------------------------------ account emails

describe("account emails", () => {
  const to = (email: string) => mail.sent.filter((m) => m.to === email);

  it("welcomes a new account with a link that sets the password, without sending the temporary one", async () => {
    const t = await teacher("Priya Menon", "priya@school.example");
    const code = await newClassAs(t.cookie);
    const added = await call(membersRoute.POST, as(t.cookie, "POST", `/v1/classes/${code}/members`, { email: "asha@school.example", name: "Asha Rao", role: "student" }), { classCode: code });
    expect(added.status).toBe(201);
    await vi.waitFor(() => expect(to("asha@school.example")).toHaveLength(1));
    const [welcome] = to("asha@school.example");
    expect(welcome.subject).toContain("Class 7 Science");
    expect(welcome.text).not.toContain(added.body.temporaryPassword);
    expect(welcome.html).not.toContain(added.body.temporaryPassword);
    expect(welcome.text).toContain("for 7 days");
    expect(welcome.html).toContain("Choose your password");

    expect((await call(resetRoute.POST, anon("POST", "/v1/auth/reset", { token: linkToken(welcome.text), password: "brand new garden words" }))).status).toBe(204);
    await appLogin("asha@school.example", "brand new garden words");
    // The first password is not a "your password changed" event.
    expect(to("asha@school.example")).toHaveLength(1);

    // Adding the same student again does not welcome them twice.
    await call(membersRoute.POST, as(t.cookie, "POST", `/v1/classes/${code}/members`, { email: "asha@school.example", role: "student" }), { classCode: code });
    expect(to("asha@school.example")).toHaveLength(1);
  });

  it("confirms a password change, and tells the owner when an admin sets a temporary one", async () => {
    const s = await makeUser("Asha Rao", "asha@school.example", "student");
    const token = await appLogin(s.email);
    expect((await call(mePassword.PUT, bearer(token, "PUT", "/v1/me/password", { current: PASS, password: "brand new garden words" }))).status).toBe(204);
    await vi.waitFor(() => expect(to(s.email)).toHaveLength(1));
    expect(to(s.email)[0].subject).toBe("Your eLearn password was changed");

    const temp = (await call(userPassword.POST, request("POST", `/v1/users/${s.id}/password`, { mode: "temporary" }), { id: s.id })).body.temporaryPassword;
    await vi.waitFor(() => expect(to(s.email)).toHaveLength(2));
    expect(to(s.email)[1].text).toContain("temporary password");
    expect(to(s.email)[1].text).not.toContain(temp);
  });

  it("a link sent to an old address stops working when the address changes", async () => {
    const made = await call(usersRoute.POST, request("POST", "/v1/users", { email: "typo@school.example", name: "New One", role: "teacher" }));
    await vi.waitFor(() => expect(to("typo@school.example")).toHaveLength(1));
    expect((await call(userRoute.PATCH, request("PATCH", `/v1/users/${made.body.user.id}`, { email: "right@school.example" }), { id: made.body.user.id })).status).toBe(200);
    const used = await call(resetRoute.POST, anon("POST", "/v1/auth/reset", { token: linkToken(to("typo@school.example")[0].text), password: "brand new garden words" }));
    expect(used.status).toBe(422);
  });

  it("never carries a stranger's link in a name, never breaks the layout, and knows made-up addresses", async () => {
    const bad = inviteEmail("a@school.example", { name: "Win at www.bad.site", url: "http://localhost:8102/reset#token=x", days: 7, audience: "staff" });
    expect(bad.text).toContain("Hello,");
    expect(bad.text + bad.html).not.toContain("bad.site");
    expect(inviteEmail("a@school.example", { name: "A & B", url: "u", days: 7, audience: "student" }).html).toContain("Hello A &amp; B,");
    for (const a of ["a@school.example", "admin@elearn.local", "a@x.test", "a@x.invalid", "a@example.com"]) expect(madeUpAddress(a), a).toBe(true);
    for (const a of ["a@gmail.com", "a@school.edu.in", "a@testing.org"]) expect(madeUpAddress(a), a).toBe(false);
  });
});
