import { beforeEach, describe, expect, it } from "vitest";
import { sql } from "drizzle-orm";
import { NextRequest } from "next/server";
import { db } from "@/db";
import { ADMIN, ctx, openapiErrors, read, request, seedAdmin } from "./helpers";
import * as contactRoute from "@/app/v1/public/contact/route";
import * as listRoute from "@/app/v1/inquiries/route";
import * as oneRoute from "@/app/v1/inquiries/[id]/route";
import * as loginRoute from "@/app/v1/auth/login/route";
import * as overviewRoute from "@/app/v1/overview/route";
import { resetAuthThrottle } from "@/lib/http";
import { resetResetLimits } from "@/lib/service/accounts";
import { hashPassword, newId } from "@/lib/auth/core";
import { users } from "@/db/schema";
import { proxy } from "@/proxy";
import { isSitePath, NAV } from "@/content/nav";

const PASS = "green leaves cook sunlight";
const message = { name: "Meera Nair", email: "meera@school.example", school: "Hill View", topic: "rollout", message: "We would like to try this with Class 7." };

type H = (r: Request, c: never) => Promise<Response>;
const call = async (h: H, req: Request, params: Record<string, string> = {}) => read(await h(req, ctx(params) as never));
const web = (method: string, url: string, body?: unknown, cookie = "") => request(method, url, body, { "x-studio-client": "web", ...(cookie ? { cookie } : {}) }, false);
const send = (body: unknown = message) => call(contactRoute.POST, web("POST", "/v1/public/contact", body));
const signIn = async (email: string, password: string) => {
  const r = await call(loginRoute.POST, web("POST", "/v1/auth/login", { email, password }));
  return r.headers.getSetCookie()[0].split(";")[0];
};
const list = (cookie: string) => call(listRoute.GET, web("GET", "/v1/inquiries", undefined, cookie));

beforeEach(async () => {
  await db.execute(sql`TRUNCATE studio_users, studio_sessions, studio_inquiries, studio_audit CASCADE`);
  await seedAdmin();
  resetAuthThrottle();
  resetResetLimits();
});

describe("contact form", () => {
  it("saves a message that only an admin can read, mark and delete", async () => {
    expect((await send()).status).toBe(204);
    const admin = await signIn(ADMIN.email, ADMIN.password);
    const got = await list(admin);
    expect(got.status).toBe(200);
    expect(got.body.inquiries).toHaveLength(1);
    const [m] = got.body.inquiries;
    expect(openapiErrors("Inquiry", m)).toEqual([]);
    expect(m).toMatchObject({ ...message, handled: false });
    expect((await call(overviewRoute.GET, web("GET", "/v1/overview", undefined, admin))).body.newMessages).toBe(1);

    const done = await call(oneRoute.PATCH, web("PATCH", `/v1/inquiries/${m.id}`, { handled: true }, admin), { id: m.id });
    expect(done.body.handled).toBe(true);
    expect((await call(overviewRoute.GET, web("GET", "/v1/overview", undefined, admin))).body.newMessages).toBeUndefined();

    await db.insert(users).values({ id: newId(), name: "Ravi", email: "ravi@school.example", role: "teacher", passwordHash: await hashPassword(PASS) });
    expect((await list(await signIn("ravi@school.example", PASS))).status).toBe(403);

    expect((await call(oneRoute.DELETE, web("DELETE", `/v1/inquiries/${m.id}`, undefined, admin), { id: m.id })).status).toBe(204);
    expect((await call(oneRoute.DELETE, web("DELETE", `/v1/inquiries/${m.id}`, undefined, admin), { id: m.id })).status).toBe(404);
  });

  it("names the fields that are wrong", async () => {
    const r = await send({ name: "", email: "nope", topic: "sales", message: "hi" });
    expect(r.status).toBe(422);
    expect(r.body.errors.map((e: { path: string }) => e.path).sort()).toEqual(["/email", "/message", "/name", "/topic"]);
  });

  it("keeps nothing from a form that filled the hidden field, and limits how often one address may write", async () => {
    expect((await send({ ...message, website: "http://spam.example" })).status).toBe(204);
    expect((await list(await signIn(ADMIN.email, ADMIN.password))).body.inquiries).toEqual([]);
    for (let i = 0; i < 5; i++) expect((await send()).status).toBe(204);
    expect((await send()).status).toBe(429);
  });
});

describe("public pages", () => {
  const visit = (cookie?: string) => proxy(new NextRequest("http://localhost:8102/", cookie ? { headers: { cookie } } : undefined));

  it('sends a visitor at "/" to the home page and leaves a signed-in person on their classes', () => {
    expect(visit().headers.get("location")).toBe("http://localhost:8102/welcome");
    expect(visit("alp_studio_session=abc").headers.get("location")).toBeNull();
  });

  it("every navigation link leads to a public page", () => {
    for (const item of NAV) {
      expect(isSitePath(item.href)).toBe(true);
      for (const sub of item.items ?? []) expect(isSitePath(sub.href.split("#")[0])).toBe(true);
    }
  });
});
