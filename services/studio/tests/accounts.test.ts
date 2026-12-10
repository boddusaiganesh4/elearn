import "dotenv/config";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { sql } from "drizzle-orm";
import { db } from "@/db";
import { ctx, openapiErrors, read, request, startPipelineDouble, startRegistryDouble, type PipelineDouble, type RegistryDouble } from "./helpers";
import { SoftPasskey } from "./webauthn";
import * as configRoute from "@/app/v1/auth/config/route";
import * as redeemRoute from "@/app/v1/auth/invites/redeem/route";
import * as passphraseLogin from "@/app/v1/auth/passphrase/route";
import * as passkeyOptions from "@/app/v1/auth/passkey/options/route";
import * as passkeyLogin from "@/app/v1/auth/passkey/route";
import * as logoutRoute from "@/app/v1/auth/logout/route";
import * as meRoute from "@/app/v1/me/route";
import * as mePassphrase from "@/app/v1/me/passphrase/route";
import * as regOptions from "@/app/v1/me/passkeys/options/route";
import * as passkeysRoute from "@/app/v1/me/passkeys/route";
import * as passkeyRoute from "@/app/v1/me/passkeys/[id]/route";
import * as tokensRoute from "@/app/v1/me/tokens/route";
import * as tokenRoute from "@/app/v1/me/tokens/[id]/route";
import * as usersRoute from "@/app/v1/users/route";
import * as userRoute from "@/app/v1/users/[id]/route";
import * as invitesRoute from "@/app/v1/invites/route";
import * as membersRoute from "@/app/v1/classes/[classCode]/members/route";
import * as memberRoute from "@/app/v1/classes/[classCode]/members/[userId]/route";
import * as classAudit from "@/app/v1/classes/[classCode]/audit/route";
import * as allAudit from "@/app/v1/audit/route";
import * as classesRoute from "@/app/v1/classes/route";
import * as classRoute from "@/app/v1/classes/[classCode]/route";
import * as chaptersRoute from "@/app/v1/classes/[classCode]/chapters/route";
import * as sourcesRoute from "@/app/v1/classes/[classCode]/chapters/[chapterId]/sources/route";
import * as generateRoute from "@/app/v1/classes/[classCode]/chapters/[chapterId]/draft/generate/route";
import * as draftRoute from "@/app/v1/classes/[classCode]/chapters/[chapterId]/draft/route";
import * as lockRoute from "@/app/v1/classes/[classCode]/chapters/[chapterId]/lock/route";
import * as approveRoute from "@/app/v1/classes/[classCode]/chapters/[chapterId]/approve/route";
import * as secondReviewRoute from "@/app/v1/classes/[classCode]/chapters/[chapterId]/second-review/route";
import * as chapterRoute from "@/app/v1/classes/[classCode]/chapters/[chapterId]/route";
import { resetAuthThrottle } from "@/lib/http";
import { ensureFirstAdminInvite } from "@/lib/service/accounts";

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
  await db.execute(sql`TRUNCATE studio_users, studio_credentials, studio_sessions, studio_api_tokens, studio_invites, studio_class_members,
    studio_challenges, studio_audit, studio_locks, studio_drafts, studio_chapters CASCADE`);
  resetAuthThrottle();
  pipe.state.mode = "succeed";
  pipe.state.down = false;
  reg.state.down = false;
});
afterEach(() => {
  delete process.env.STUDIO_MODE;
});

// ------------------------------------------------------------------ helpers

type H = (r: Request, c: never) => Promise<Response>;
const call = async (h: H, req: Request, params: Record<string, string> = {}) => read(await h(req, ctx(params) as never));
/** A request from the studio page of a signed-in person: session cookie plus the client header. */
const as = (cookie: string, method: string, url: string, body?: unknown, extra: Record<string, string> = {}) =>
  request(method, url, body, { cookie, "x-studio-client": "web", ...extra }, false);
const anon = (method: string, url: string, body?: unknown) => request(method, url, body, {}, false);
const cookieOf = (r: { headers: Headers }) => (r.headers.get("set-cookie") ?? "").split(";")[0];

async function invite(body: Record<string, unknown>, by?: string) {
  const r = await call(invitesRoute.POST, by ? as(by, "POST", "/v1/invites", body) : request("POST", "/v1/invites", body));
  expect(r.status).toBe(201);
  return r.body as { code: string; id: string; role: string };
}

async function join(code: string, name: string, passphrase: string | null = PASS) {
  const r = await call(redeemRoute.POST, anon("POST", "/v1/auth/invites/redeem", { code, name, ...(passphrase ? { passphrase } : {}) }));
  expect(r.status, JSON.stringify(r.body)).toBe(201);
  return { cookie: cookieOf(r), user: r.body.user as { id: string; name: string; role: string } };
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

// ------------------------------------------------------------------ tests

describe("sign-in options", () => {
  it("local mode offers the shared token; production mode refuses it", async () => {
    expect((await call(configRoute.GET, anon("GET", "/v1/auth/config"))).body).toMatchObject({ sharedToken: true, production: false });
    expect((await call(meRoute.GET, request("GET", "/v1/me"))).body).toMatchObject({ name: "Local teacher", role: "admin", via: "shared" });
    process.env.STUDIO_MODE = "production";
    expect((await call(configRoute.GET, anon("GET", "/v1/auth/config"))).body).toMatchObject({ sharedToken: false, needsFirstAdmin: true });
    const r = await call(classesRoute.GET, request("GET", "/v1/classes"));
    expect(r.status).toBe(401);
  });

  it("routes without URL parameters work when Next passes params as undefined", async () => {
    const res = await meRoute.GET(request("GET", "/v1/me"), { params: Promise.resolve(undefined) } as never);
    expect(res.status).toBe(200);
  });

  it("production mode with no accounts writes a one-time first-admin invite to a file, not the log", async () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "alp-studio-"));
    process.env.STUDIO_MODE = "production";
    process.env.DATA_DIR = dir;
    try {
      const file = await ensureFirstAdminInvite();
      expect(file).toBe(path.join(dir, "first-admin-invite.txt"));
      const code = /([A-Z0-9]{4}-[A-Z0-9]{4}-[A-Z0-9]{4})/.exec(fs.readFileSync(file!, "utf-8"))![1];
      const admin = await join(code, "Head Teacher");
      expect(admin.user.role).toBe("admin");
      expect(await ensureFirstAdminInvite()).toBeNull();
      expect(fs.existsSync(file!)).toBe(false);
    } finally {
      delete process.env.DATA_DIR;
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });
});

describe("invites and passphrases", () => {
  it("an invite becomes a signed-in account; the code works once and is case and dash tolerant", async () => {
    const { code } = await invite({ role: "teacher" });
    const loose = code.toLowerCase().replace(/-/g, " ");
    const t = await join(loose, "Mrs. Lakshmi");
    expect(t.cookie).toMatch(/^alp_studio_session=/);
    const me = await call(meRoute.GET, as(t.cookie, "GET", "/v1/me"));
    expect(me.body).toMatchObject({ name: "Mrs. Lakshmi", role: "teacher", via: "session", hasPassphrase: true, passkeys: 0 });
    const again = await call(redeemRoute.POST, anon("POST", "/v1/auth/invites/redeem", { code, name: "Someone Else", passphrase: PASS }));
    expect(again.status).toBe(422);
    expect(again.body.errors[0].path).toBe("/code");
  });

  it("the session cookie is HttpOnly and SameSite, and writes need the studio client header", async () => {
    const r = await call(redeemRoute.POST, anon("POST", "/v1/auth/invites/redeem", { code: (await invite({ role: "teacher" })).code, name: "Mr. Rao", passphrase: PASS }));
    const setCookie = r.headers.get("set-cookie")!;
    expect(setCookie).toMatch(/HttpOnly/);
    expect(setCookie).toMatch(/SameSite=Lax/);
    const cookie = cookieOf(r);
    const noHeader = request("POST", "/v1/classes", { name: "X", subject: "S", grade: 7, language: "hi" }, { cookie }, false);
    expect((await call(classesRoute.POST, noHeader)).status).toBe(403);
    expect((await call(classesRoute.GET, request("GET", "/v1/classes", undefined, { cookie }, false))).status).toBe(200);
  });

  it("passphrase rules, sign-in, the same answer for an unknown name, and the throttle", async () => {
    const { code } = await invite({ role: "teacher" });
    const short = await call(redeemRoute.POST, anon("POST", "/v1/auth/invites/redeem", { code, name: "Asha Rao", passphrase: "short one" }));
    expect(short.status).toBe(422);
    expect(short.body.errors[0].path).toBe("/passphrase");
    const named = await call(redeemRoute.POST, anon("POST", "/v1/auth/invites/redeem", { code, name: "Asha Rao", passphrase: "i am asha rao the teacher" }));
    expect(named.body.errors[0].message).toMatch(/name/);
    await join(code, "Asha Rao");

    const ok = await call(passphraseLogin.POST, anon("POST", "/v1/auth/passphrase", { name: "  asha   RAO ", passphrase: PASS }));
    expect(ok.status).toBe(200);
    expect(cookieOf(ok)).toMatch(/^alp_studio_session=/);
    const wrong = await call(passphraseLogin.POST, anon("POST", "/v1/auth/passphrase", { name: "Asha Rao", passphrase: "not the right passphrase" }));
    const unknown = await call(passphraseLogin.POST, anon("POST", "/v1/auth/passphrase", { name: "Nobody Here", passphrase: PASS }));
    expect(wrong.status).toBe(401);
    expect(unknown.status).toBe(401);
    expect(unknown.body.detail).toBe(wrong.body.detail);
    for (let i = 0; i < 8; i++) await call(passphraseLogin.POST, anon("POST", "/v1/auth/passphrase", { name: "Asha Rao", passphrase: "still the wrong one" }));
    const blocked = await call(passphraseLogin.POST, anon("POST", "/v1/auth/passphrase", { name: "Asha Rao", passphrase: PASS }));
    expect(blocked.status).toBe(429);
  });

  it("changing the passphrase needs the current one and ends other sessions", async () => {
    const t = await join((await invite({ role: "teacher" })).code, "Mr. Rao");
    const other = cookieOf(await call(passphraseLogin.POST, anon("POST", "/v1/auth/passphrase", { name: "Mr. Rao", passphrase: PASS })));
    const bad = await call(mePassphrase.PUT, as(t.cookie, "PUT", "/v1/me/passphrase", { current: "wrong wrong wrong wrong", passphrase: "a brand new long passphrase" }));
    expect(bad.status).toBe(422);
    const good = await call(mePassphrase.PUT, as(t.cookie, "PUT", "/v1/me/passphrase", { current: PASS, passphrase: "a brand new long passphrase" }));
    expect(good.status).toBe(204);
    expect((await call(meRoute.GET, as(other, "GET", "/v1/me"))).status).toBe(401);
    expect((await call(meRoute.GET, as(t.cookie, "GET", "/v1/me"))).status).toBe(200);
    // Removing the passphrase is refused while it is the only way to sign in.
    const removeOnly = await call(mePassphrase.PUT, as(t.cookie, "PUT", "/v1/me/passphrase", { current: "a brand new long passphrase", passphrase: null }));
    expect(removeOnly.status).toBe(409);
  });
});

describe("passkeys", () => {
  it("registers a passkey and signs in with it, without typing a name; the counter moves", async () => {
    const t = await join((await invite({ role: "teacher" })).code, "Mrs. Lakshmi", null);
    const key = new SoftPasskey();
    const opts = await call(regOptions.POST, as(t.cookie, "POST", "/v1/me/passkeys/options"));
    expect(opts.status).toBe(200);
    expect(opts.body.options.rp.id).toBe("localhost");
    const reg1 = await call(passkeysRoute.POST, as(t.cookie, "POST", "/v1/me/passkeys", { challengeId: opts.body.challengeId, response: key.register(opts.body.options), label: "My phone" }));
    expect(reg1.status, JSON.stringify(reg1.body)).toBe(201);
    expect(reg1.body).toMatchObject({ id: key.id, label: "My phone" });

    const login = await call(passkeyOptions.POST, anon("POST", "/v1/auth/passkey/options"));
    expect(login.body.options.allowCredentials ?? []).toEqual([]);
    const signed = await call(passkeyLogin.POST, anon("POST", "/v1/auth/passkey", { challengeId: login.body.challengeId, response: key.authenticate(login.body.options) }));
    expect(signed.status, JSON.stringify(signed.body)).toBe(200);
    expect(signed.body.user.name).toBe("Mrs. Lakshmi");
    const listed = await call(passkeysRoute.GET, as(cookieOf(signed), "GET", "/v1/me/passkeys"));
    expect(listed.body[0].lastUsedAt).toBeTruthy();

    // A challenge works once; a response for another origin or a replayed counter is refused.
    const reuse = await call(passkeyLogin.POST, anon("POST", "/v1/auth/passkey", { challengeId: login.body.challengeId, response: key.authenticate(login.body.options) }));
    expect(reuse.status).toBe(422);
    const o2 = (await call(passkeyOptions.POST, anon("POST", "/v1/auth/passkey/options"))).body;
    const phish = await call(passkeyLogin.POST, anon("POST", "/v1/auth/passkey", { challengeId: o2.challengeId, response: key.authenticate(o2.options, undefined, "http://evil.test") }));
    expect(phish.status).toBe(401);
    const o3 = (await call(passkeyOptions.POST, anon("POST", "/v1/auth/passkey/options"))).body;
    key.counter = 0;
    const cloned = await call(passkeyLogin.POST, anon("POST", "/v1/auth/passkey", { challengeId: o3.challengeId, response: key.authenticate(o3.options) }));
    expect(cloned.status).toBe(401);
  });

  it("an unknown passkey is refused, and the only sign-in method cannot be removed", async () => {
    const t = await join((await invite({ role: "teacher" })).code, "Mr. Rao", null);
    const key = new SoftPasskey();
    const opts = (await call(regOptions.POST, as(t.cookie, "POST", "/v1/me/passkeys/options"))).body;
    await call(passkeysRoute.POST, as(t.cookie, "POST", "/v1/me/passkeys", { challengeId: opts.challengeId, response: key.register(opts.options) }));
    const stranger = new SoftPasskey();
    const o = (await call(passkeyOptions.POST, anon("POST", "/v1/auth/passkey/options"))).body;
    expect((await call(passkeyLogin.POST, anon("POST", "/v1/auth/passkey", { challengeId: o.challengeId, response: stranger.authenticate(o.options) }))).status).toBe(401);
    const del = await call(passkeyRoute.DELETE, as(t.cookie, "DELETE", `/v1/me/passkeys/${key.id}`), { id: key.id });
    expect(del.status).toBe(409);
    expect((await call(mePassphrase.PUT, as(t.cookie, "PUT", "/v1/me/passphrase", { passphrase: PASS }))).status).toBe(204);
  });
});

describe("roles and classes", () => {
  it("a teacher sees only their classes; reviewers read but cannot change; non-members get 404", async () => {
    const lakshmi = await join((await invite({ role: "teacher" })).code, "Mrs. Lakshmi");
    const rao = await join((await invite({ role: "teacher" })).code, "Mr. Rao");
    const code = await newClassAs(lakshmi.cookie);
    await newClassAs(rao.cookie);
    const mine = await call(classesRoute.GET, as(lakshmi.cookie, "GET", "/v1/classes"));
    expect(mine.body.map((c: { classCode: string }) => c.classCode)).toEqual([code]);
    expect((await call(classRoute.GET, as(rao.cookie, "GET", `/v1/classes/${code}`), { classCode: code })).status).toBe(404);
    expect((await call(classesRoute.GET, request("GET", "/v1/classes"))).body).toHaveLength(2); // the shared token is an admin

    const inv = await invite({ classCode: code, classRole: "reviewer" }, lakshmi.cookie);
    expect(inv.role).toBe("reviewer");
    const asha = await join(inv.code, "Asha Reviewer");
    expect((await call(classRoute.GET, as(asha.cookie, "GET", `/v1/classes/${code}`), { classCode: code })).status).toBe(200);
    const create = await call(chaptersRoute.POST, as(asha.cookie, "POST", `/v1/classes/${code}/chapters`, { chapterId: CH, title: "T" }), { classCode: code });
    expect(create.status).toBe(403);
    expect((await call(classesRoute.POST, as(asha.cookie, "POST", "/v1/classes", { name: "X", subject: "S", grade: 7, language: "hi" }))).status).toBe(403);

    // Teachers cannot hand out admin, or invite to a class they do not teach.
    const sneaky = await call(invitesRoute.POST, as(lakshmi.cookie, "POST", "/v1/invites", { classCode: code, classRole: "teacher", role: "admin" }));
    expect(sneaky.body.role).toBe("teacher");
    expect((await call(invitesRoute.POST, as(rao.cookie, "POST", "/v1/invites", { classCode: code, classRole: "teacher" }))).status).toBe(404);
    expect((await call(invitesRoute.POST, as(rao.cookie, "POST", "/v1/invites", { role: "teacher" }))).status).toBe(403);
  });

  it("members: add by name, list, and a class keeps at least one teacher", async () => {
    const lakshmi = await join((await invite({ role: "teacher" })).code, "Mrs. Lakshmi");
    const rao = await join((await invite({ role: "teacher" })).code, "Mr. Rao");
    const code = await newClassAs(lakshmi.cookie);
    const p = { classCode: code };
    const added = await call(membersRoute.POST, as(lakshmi.cookie, "POST", `/v1/classes/${code}/members`, { name: "mr. rao", role: "reviewer" }), p);
    expect(added.body).toMatchObject({ name: "Mr. Rao", role: "reviewer" });
    expect((await call(membersRoute.POST, as(lakshmi.cookie, "POST", `/v1/classes/${code}/members`, { name: "Nobody" }), p)).status).toBe(422);
    const list = await call(membersRoute.GET, as(rao.cookie, "GET", `/v1/classes/${code}/members`), p);
    expect(list.body.map((m: { name: string }) => m.name)).toEqual(["Mr. Rao", "Mrs. Lakshmi"]);
    const last = await call(memberRoute.DELETE, as(lakshmi.cookie, "DELETE", `/v1/classes/${code}/members/${lakshmi.user.id}`), { ...p, userId: lakshmi.user.id });
    expect(last.status).toBe(409);
    expect((await call(memberRoute.DELETE, as(lakshmi.cookie, "DELETE", `/v1/classes/${code}/members/${rao.user.id}`), { ...p, userId: rao.user.id })).status).toBe(204);
    expect((await call(classRoute.GET, as(rao.cookie, "GET", `/v1/classes/${code}`), p)).status).toBe(404);
  });

  it("admins manage people; disabling ends sessions and tokens at once", async () => {
    const admin = await join((await invite({ role: "admin" })).code, "Head Teacher");
    const rao = await join((await invite({ role: "teacher" }, admin.cookie)).code, "Mr. Rao");
    expect((await call(usersRoute.GET, as(rao.cookie, "GET", "/v1/users"))).status).toBe(403);
    const tok = await call(tokensRoute.POST, as(rao.cookie, "POST", "/v1/me/tokens", { label: "backup script" }));
    expect(tok.body.token).toMatch(/^alp_/);
    const viaToken = await call(meRoute.GET, request("GET", "/v1/me", undefined, { Authorization: `Bearer ${tok.body.token}` }, false));
    expect(viaToken.body).toMatchObject({ name: "Mr. Rao", via: "token" });

    const people = await call(usersRoute.GET, as(admin.cookie, "GET", "/v1/users"));
    expect(people.body.map((u: { name: string }) => u.name)).toEqual(["Head Teacher", "Mr. Rao"]);
    const self = await call(userRoute.PATCH, as(admin.cookie, "PATCH", `/v1/users/${admin.user.id}`, { disabled: true }), { id: admin.user.id });
    expect(self.status).toBe(409);
    const off = await call(userRoute.PATCH, as(admin.cookie, "PATCH", `/v1/users/${rao.user.id}`, { disabled: true }), { id: rao.user.id });
    expect(off.body).toMatchObject({ disabled: true });
    expect((await call(meRoute.GET, as(rao.cookie, "GET", "/v1/me"))).status).toBe(401);
    expect((await call(meRoute.GET, request("GET", "/v1/me", undefined, { Authorization: `Bearer ${tok.body.token}` }, false))).status).toBe(401);
    expect((await call(passphraseLogin.POST, anon("POST", "/v1/auth/passphrase", { name: "Mr. Rao", passphrase: PASS }))).status).toBe(401);
  });

  it("API tokens can be revoked", async () => {
    const t = await join((await invite({ role: "teacher" })).code, "Mr. Rao");
    const tok = (await call(tokensRoute.POST, as(t.cookie, "POST", "/v1/me/tokens", {}))).body;
    expect((await call(tokenRoute.DELETE, as(t.cookie, "DELETE", `/v1/me/tokens/${tok.id}`), { id: tok.id })).status).toBe(204);
    expect((await call(meRoute.GET, request("GET", "/v1/me", undefined, { Authorization: `Bearer ${tok.token}` }, false))).status).toBe(401);
  });

  it("logout ends the session", async () => {
    const t = await join((await invite({ role: "teacher" })).code, "Mr. Rao");
    const out = await logoutRoute.POST(as(t.cookie, "POST", "/v1/auth/logout"), ctx({}) as never);
    expect(out.status).toBe(204);
    expect(out.headers.get("set-cookie")).toMatch(/Max-Age=0/);
    expect((await call(meRoute.GET, as(t.cookie, "GET", "/v1/me"))).status).toBe(401);
  });
});

describe("locks, approval and the second reviewer", () => {
  it("the lock shows who holds it; approval uses the signed-in name; the second reviewer must be another account", async () => {
    const lakshmi = await join((await invite({ role: "teacher" })).code, "Mrs. Lakshmi");
    const code = await newClassAs(lakshmi.cookie);
    const rao = await join((await invite({ classCode: code, classRole: "teacher" }, lakshmi.cookie)).code, "Mr. Rao");
    const asha = await join((await invite({ classCode: code, classRole: "reviewer" }, lakshmi.cookie)).code, "Asha Reviewer");
    const { p, base, lock } = await approvedChapterAs(lakshmi.cookie, code);
    expect(lock.body.holderName).toBe("Mrs. Lakshmi");
    const steal = await call(lockRoute.POST, as(rao.cookie, "POST", `${base}/lock`, { holder: "tab-2" }), p);
    expect(steal.status).toBe(423);
    expect(steal.body.holderName).toBe("Mrs. Lakshmi");
    expect(steal.body.detail).toMatch(/^Mrs\. Lakshmi has/);
    expect((await call(chapterRoute.GET, as(asha.cookie, "GET", base), p)).body.lock.holderName).toBe("Mrs. Lakshmi");
    expect((await call(draftRoute.PUT, as(asha.cookie, "PUT", `${base}/draft`, {}, { "If-Match": '"1"', "X-Lock-Holder": "tab-1" }), p)).status).toBe(403);

    const typed = await call(approveRoute.POST, as(lakshmi.cookie, "POST", `${base}/approve`, { approvedBy: "Mrs. Lakshmi", secondReviewer: "Mr. Rao" }), p);
    expect(typed.status).toBe(422);
    const ok = await call(approveRoute.POST, as(lakshmi.cookie, "POST", `${base}/approve`, { approvedBy: "someone else" }), p);
    expect(ok.status).toBe(200);
    expect(ok.body.review).toMatchObject({ status: "approved", approvedBy: "Mrs. Lakshmi" });

    const selfSign = await call(secondReviewRoute.POST, as(lakshmi.cookie, "POST", `${base}/second-review`), p);
    expect(selfSign.status).toBe(422);
    const shared = await call(secondReviewRoute.POST, request("POST", `${base}/second-review`), p);
    expect(shared.status).toBe(403);
    const signed = await call(secondReviewRoute.POST, as(asha.cookie, "POST", `${base}/second-review`), p);
    expect(signed.status).toBe(200);
    expect(signed.body.review).toMatchObject({ approvedBy: "Mrs. Lakshmi", secondReviewer: "Asha Reviewer" });
    expect((await call(secondReviewRoute.POST, as(rao.cookie, "POST", `${base}/second-review`), p)).status).toBe(409);
  });

  it("the activity log records who did what, filters by class, and exports safe CSV", async () => {
    const lakshmi = await join((await invite({ role: "teacher" })).code, "=Mrs. Lakshmi");
    const code = await newClassAs(lakshmi.cookie);
    const asha = await join((await invite({ classCode: code, classRole: "reviewer" }, lakshmi.cookie)).code, "Asha Reviewer");
    const { p, base } = await approvedChapterAs(lakshmi.cookie, code);
    await call(approveRoute.POST, as(lakshmi.cookie, "POST", `${base}/approve`, {}), p);
    await call(secondReviewRoute.POST, as(asha.cookie, "POST", `${base}/second-review`), p);

    const log = await call(classAudit.GET, as(lakshmi.cookie, "GET", `/v1/classes/${code}/audit`), { classCode: code });
    const actions = log.body.map((e: { action: string; userName: string }) => `${e.userName}:${e.action}`).reverse();
    expect(actions).toEqual([
      "=Mrs. Lakshmi:class_created", "=Mrs. Lakshmi:invite_created", "Asha Reviewer:invite_redeemed", "=Mrs. Lakshmi:chapter_created",
      "=Mrs. Lakshmi:source_uploaded", "=Mrs. Lakshmi:draft_generated", "=Mrs. Lakshmi:approved", "Asha Reviewer:second_review",
    ]);
    expect((await call(classAudit.GET, as(asha.cookie, "GET", `/v1/classes/${code}/audit`), { classCode: code })).status).toBe(403);
    const csv = await classAudit.GET(as(lakshmi.cookie, "GET", `/v1/classes/${code}/audit?format=csv`), ctx({ classCode: code }) as never);
    expect(csv.headers.get("content-type")).toMatch(/text\/csv/);
    const text = await csv.text();
    expect(text.split("\r\n")[0]).toBe("at,person,action,classCode,chapterId,detail");
    expect(text).toContain(`"'=Mrs. Lakshmi"`);
    expect(text).not.toMatch(/,"=Mrs/);
    expect((await call(allAudit.GET, as(lakshmi.cookie, "GET", "/v1/audit"))).status).toBe(403);
    expect((await call(allAudit.GET, request("GET", "/v1/audit"))).body.length).toBeGreaterThanOrEqual(8);
  });
});

describe("contract", () => {
  it("account responses match studio-api.yaml", async () => {
    const made = await call(invitesRoute.POST, request("POST", "/v1/invites", { role: "teacher" }));
    expect(openapiErrors("Invite", made.body)).toEqual([]);
    const lakshmi = await join(made.body.code, "Mrs. Lakshmi");
    const code = await newClassAs(lakshmi.cookie);
    const ok = (component: string, data: unknown) => expect(openapiErrors(component, data), component).toEqual([]);

    ok("User", lakshmi.user);
    ok("Me", (await call(meRoute.GET, as(lakshmi.cookie, "GET", "/v1/me"))).body);
    for (const u of (await call(usersRoute.GET, request("GET", "/v1/users"))).body) ok("User", u);
    for (const i of (await call(invitesRoute.GET, request("GET", "/v1/invites"))).body) ok("Invite", i);
    for (const m of (await call(membersRoute.GET, as(lakshmi.cookie, "GET", `/v1/classes/${code}/members`), { classCode: code })).body) ok("Member", m);

    const key = new SoftPasskey();
    const opts = await call(regOptions.POST, as(lakshmi.cookie, "POST", "/v1/me/passkeys/options"));
    const added = await call(passkeysRoute.POST, as(lakshmi.cookie, "POST", "/v1/me/passkeys", { challengeId: opts.body.challengeId, response: key.register(opts.body.options) }));
    ok("Passkey", added.body);
    const tok = await call(tokensRoute.POST, as(lakshmi.cookie, "POST", "/v1/me/tokens", { label: "Sync script" }));
    ok("ApiToken", tok.body);
    for (const e of (await call(classAudit.GET, as(lakshmi.cookie, "GET", `/v1/classes/${code}/audit`), { classCode: code })).body) ok("AuditEntry", e);
  });
});
