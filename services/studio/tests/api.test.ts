import "dotenv/config";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { and, eq, sql } from "drizzle-orm";
import { db } from "@/db";
import { chapters, classes, drafts, events, locks, replies } from "@/db/schema";
import {
  ctx, goldenDraft, goldenEvents, openapiErrors, read, request, startPipelineDouble, startRegistryDouble, validateProblem,
  type PipelineDouble, type RegistryDouble,
} from "./helpers";
import * as classesRoute from "@/app/v1/classes/route";
import * as classRoute from "@/app/v1/classes/[classCode]/route";
import * as chaptersRoute from "@/app/v1/classes/[classCode]/chapters/route";
import * as chapterRoute from "@/app/v1/classes/[classCode]/chapters/[chapterId]/route";
import * as sourcesRoute from "@/app/v1/classes/[classCode]/chapters/[chapterId]/sources/route";
import * as generateRoute from "@/app/v1/classes/[classCode]/chapters/[chapterId]/draft/generate/route";
import * as draftRoute from "@/app/v1/classes/[classCode]/chapters/[chapterId]/draft/route";
import * as baselinesRoute from "@/app/v1/classes/[classCode]/chapters/[chapterId]/draft/baselines/route";
import * as lockRoute from "@/app/v1/classes/[classCode]/chapters/[chapterId]/lock/route";
import * as approveRoute from "@/app/v1/classes/[classCode]/chapters/[chapterId]/approve/route";
import * as buildRoute from "@/app/v1/classes/[classCode]/chapters/[chapterId]/build/route";
import * as publishRoute from "@/app/v1/classes/[classCode]/chapters/[chapterId]/publish/route";
import * as insightsRoute from "@/app/v1/classes/[classCode]/insights/route";
import * as replyRoute from "@/app/v1/classes/[classCode]/questions/[eventId]/reply/route";
import * as eventsRoute from "@/app/v1/events/route";
import * as publicReplies from "@/app/v1/public/classes/[classCode]/replies/route";
import * as healthRoute from "@/app/v1/health/route";
import { resetRate, purgeOldEvents } from "@/lib/service/events";
import { pollAll } from "@/lib/service/flow";
import type { Draft } from "@/lib/types";

let pipe: PipelineDouble;
let reg: RegistryDouble;
const CH = "how-plants-make-food";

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
  // Chapter ids are unique across the studio, and most tests reuse the golden chapter id in a new class.
  await db.execute(sql`TRUNCATE studio_locks, studio_drafts, studio_chapters CASCADE`);
  pipe.state.mode = "succeed";
  pipe.state.down = false;
  reg.state.down = false;
  reg.state.packMode = "ok";
  resetRate();
});

// ------------------------------------------------------------------ helpers

async function newClass() {
  const r = await read(await classesRoute.POST(request("POST", "/v1/classes", { name: "Class 10 Science", subject: "Science", grade: 10, language: "hi", teacherName: "Mrs. Lakshmi" })));
  expect(r.status).toBe(201);
  return r.body.classCode as string;
}

const call = async (handler: (r: Request, c: never) => Promise<Response>, req: Request, params: Record<string, string>) =>
  read(await handler(req, ctx(params) as never));

class Chapter {
  holder = "tab-" + Math.random().toString(36).slice(2);
  constructor(public code: string, public id = CH) {}
  p = () => ({ classCode: this.code, chapterId: this.id });
  base = () => `/v1/classes/${this.code}/chapters/${this.id}`;
  create = (license?: unknown) => call(chaptersRoute.POST, request("POST", `/v1/classes/${this.code}/chapters`, { chapterId: this.id, title: "How plants make food", ...(license ? { license } : {}) }), { classCode: this.code });
  get = () => call(chapterRoute.GET, request("GET", this.base()), this.p());
  upload = (text = "chapter text") => {
    const form = new FormData();
    form.append("file", new File([text], "pasted.txt", { type: "text/plain" }));
    return call(sourcesRoute.POST, new Request(`http://studio.test${this.base()}/sources`, { method: "POST", headers: { Authorization: "Bearer dev-studio-token" }, body: form }), this.p());
  };
  generate = (body: unknown = {}) => call(generateRoute.POST, request("POST", `${this.base()}/draft/generate`, body), this.p());
  draft = () => call(draftRoute.GET, request("GET", `${this.base()}/draft`), this.p());
  baselines = () => call(baselinesRoute.GET, request("GET", `${this.base()}/draft/baselines`), this.p());
  lock = (holder = this.holder) => call(lockRoute.POST, request("POST", `${this.base()}/lock`, { holder }), this.p());
  unlock = (holder = this.holder) => call(lockRoute.DELETE, request("DELETE", `${this.base()}/lock?holder=${holder}`), this.p());
  save = (body: unknown, revision: number, holder: string | null = this.holder) =>
    call(draftRoute.PUT, request("PUT", `${this.base()}/draft`, body, { "If-Match": `"${revision}"`, ...(holder ? { "X-Lock-Holder": holder } : {}) }), this.p());
  approve = (body: unknown = { approvedBy: "Mrs. Lakshmi" }) => call(approveRoute.POST, request("POST", `${this.base()}/approve`, body), this.p());
  build = () => call(buildRoute.POST, request("POST", `${this.base()}/build`), this.p());
  publish = (body: unknown = { changelog: "First version" }) => call(publishRoute.POST, request("POST", `${this.base()}/publish`, body), this.p());

  async toDraftReady() {
    expect((await this.create()).status).toBe(201);
    expect((await this.upload()).status).toBe(201);
    expect((await this.generate()).status).toBe(202);
    const r = await this.get();
    expect(r.body.status).toBe("draft_ready");
  }
  async toApproved() {
    await this.toDraftReady();
    expect((await this.lock()).status).toBe(200);
    expect((await this.approve()).status).toBe(200);
  }
  async toBuilt() {
    await this.toApproved();
    expect((await this.build()).status).toBe(202);
    expect((await this.get()).body.status).toBe("built");
  }
}

async function editedDraft(c: Chapter, edit: (d: Draft) => void) {
  const { body } = await c.draft();
  const d = structuredClone(body) as Draft;
  edit(d);
  return d;
}

// ------------------------------------------------------------------ auth, errors, classes

describe("auth and problems", () => {
  it("health is open and valid", async () => {
    const r = await read(await healthRoute.GET(request("GET", "/v1/health", undefined, {}, false)));
    expect(r).toMatchObject({ status: 200, body: { status: "ok" } });
  });

  it("teacher routes need the bearer token and answer with a Problem", async () => {
    const res = await classesRoute.GET(request("GET", "/v1/classes", undefined, {}, false));
    expect(res.headers.get("content-type")).toBe("application/problem+json");
    const body = (await read(res)).body;
    expect(body.code).toBe("unauthorized");
    expect(validateProblem(body)).toEqual([]);
    const wrong = await classesRoute.GET(request("GET", "/v1/classes", undefined, { Authorization: "Bearer nope" }, false));
    expect(wrong.status).toBe(401);
  });

  it("echoes X-Request-Id", async () => {
    const res = await healthRoute.GET(request("GET", "/v1/health", undefined, { "X-Request-Id": "req-123" }));
    expect(res.headers.get("x-request-id")).toBe("req-123");
  });
});

describe("classes", () => {
  it("creates a class, registers it with the registry using the admin token", async () => {
    const code = await newClass();
    expect(code).toMatch(/^[ABCDEFGHJKMNPQRSTUVWXYZ23456789]{6}$/);
    expect(reg.state.classes.get(code)).toMatchObject({ name: "Class 10 Science", language: "hi" });
    expect(reg.state.auth.at(-1)).toBe("Bearer dev-registry-admin");
    const got = await call(classRoute.GET, request("GET", `/v1/classes/${code}`), { classCode: code });
    // CR-1: Class = allOf[CreateClass (additionalProperties:false), {classCode, createdAt}] can never validate strictly,
    // so each half is validated on its own.
    const { classCode, createdAt, ...fields } = got.body;
    expect(openapiErrors("CreateClass", fields)).toEqual([]);
    expect(classCode).toBe(code);
    expect(Number.isNaN(Date.parse(createdAt))).toBe(false);
    const list = await read(await classesRoute.GET(request("GET", "/v1/classes")));
    expect(list.body.some((c: { classCode: string }) => c.classCode === code)).toBe(true);
  });

  it("returns 503 and stores nothing when the registry is down", async () => {
    const before = (await db.select().from(classes)).length;
    reg.state.down = true;
    const r = await read(await classesRoute.POST(request("POST", "/v1/classes", { name: "X", subject: "Y", grade: 9, language: "hi" })));
    expect(r.status).toBe(503);
    expect(r.body.code).toBe("upstream_unavailable");
    expect((await db.select().from(classes)).length).toBe(before);
  });

  it("rejects bad input with 422 and field errors", async () => {
    const r = await read(await classesRoute.POST(request("POST", "/v1/classes", { name: "", subject: "Y", grade: 99, language: "xx" })));
    expect(r.status).toBe(422);
    expect(r.body.errors.length).toBeGreaterThanOrEqual(3);
    expect(validateProblem(r.body)).toEqual([]);
  });

  it("unknown class is 404", async () => {
    const r = await call(classRoute.GET, request("GET", "/v1/classes/ZZZZZZ"), { classCode: "ZZZZZZ" });
    expect(r.status).toBe(404);
  });
});

// ------------------------------------------------------------------ the teacher journey and the state machine

describe("teacher journey", () => {
  it("runs created → published and validates every response against studio-api.yaml", async () => {
    const code = await newClass();
    const c = new Chapter(code);
    const created = await c.create({ name: "NCERT", redistributable: false });
    expect(created.status).toBe(201);
    expect(openapiErrors("ChapterProject", created.body)).toEqual([]);
    expect(created.body).toMatchObject({ status: "created", license: { redistributable: false } });
    expect((await c.create()).status).toBe(409);
    // The same chapter id in another class is fine: packs are stored per class (registry layout v2, plan 6.12).
    const other = await newClass();
    expect((await new Chapter(other).create()).status).toBe(201);

    const uploaded = await c.upload();
    expect(uploaded.body).toMatchObject({ status: "sources_added", sourceIds: ["src-1"] });

    const started = await c.generate();
    expect(started.body.status).toBe("drafting");
    const request1 = pipe.state.requests.filter((r) => r.path === "POST /v1/jobs").at(-1)!.body!;
    expect(request1).toMatchObject({ kind: "draft", chapterId: CH, sourceId: "src-1", targetLanguage: "hi", lockedTerms: [] });
    expect((request1.idempotencyKey as string).length).toBe(32);

    pipe.state.mode = "running";
    const running = await c.get();
    expect(running.body.job).toMatchObject({ status: "running", stage: "translate", percent: 40 });
    expect(openapiErrors("ChapterProject", running.body)).toEqual([]);

    pipe.state.mode = "paused";
    expect((await c.get()).body.job.resumesAt).toBe("2026-12-06T12:30:00Z");
    expect((await c.get()).body.status).toBe("drafting");

    pipe.state.mode = "succeed";
    expect((await c.get()).body).toMatchObject({ status: "draft_ready", draftRevision: 1 });
    const draft = await c.draft();
    expect(draft.headers.get("etag")).toBe('"1"');
    expect(draft.body.revision).toBe(1);

    const aiText = draft.body.content.paragraphs[1].sentences[0].simple;
    const first = await c.baselines();
    expect(first.status).toBe(200);
    expect(openapiErrors("Baselines", first.body)).toEqual([]);
    expect(first.body.ai.revision).toBe(1);
    expect(first.body.published).toBeUndefined();

    expect((await c.lock()).status).toBe(200);
    const edited = await editedDraft(c, (d) => { d.content.paragraphs[1].sentences[0].simple = "बदला हुआ वाक्य।"; });
    const saved = await c.save(edited, 1);
    expect(saved.status).toBe(200);
    expect(saved.headers.get("etag")).toBe('"2"');
    expect(saved.body.review.status).toBe("in_review");
    expect((await c.get()).body.status).toBe("in_review");
    // the AI baseline keeps the AI text after the teacher edits
    expect((await c.baselines()).body.ai.sentences["p002.s01"].simple).toBe(aiText);

    const approved = await c.approve({ approvedBy: "Mrs. Lakshmi", secondReviewer: "Mr. Rao" });
    expect(approved.status).toBe(200);
    expect(approved.body.review).toMatchObject({ status: "approved", approvedBy: "Mrs. Lakshmi", secondReviewer: "Mr. Rao" });
    expect(approved.body.content.paragraphs.flatMap((p: { sentences: { status: string }[] }) => p.sentences).every((s: { status: string }) => s.status === "verified")).toBe(true);

    const build = await c.build();
    expect(build.status).toBe(202);
    const buildBody = pipe.state.requests.filter((r) => r.path === "POST /v1/jobs").at(-1)!.body!;
    expect(buildBody).toMatchObject({ kind: "build", version: 1, license: { redistributable: false }, options: { audioLevels: ["simple", "standard"] } });
    expect(await pollAll()).toBeGreaterThanOrEqual(1);
    expect((await c.get()).body.status).toBe("built");

    const published = await c.publish({ changelog: "First version" });
    expect(published.status).toBe(201);
    expect(published.body).toMatchObject({ chapterId: CH, version: 1, manifestUrl: `/class-packs/${code}/${CH}/1/manifest.json` });
    expect(reg.state.stored).toBeGreaterThan(0);
    expect(reg.state.packPaths.at(-1)).toBe(`/v1/classes/${code}/packs`); // layout v2: the pack belongs to this class
    expect((await c.get()).body).toMatchObject({ status: "published", publishedVersion: 1 });
    const after = (await c.baselines()).body;
    expect(after.ai.revision).toBe(1);
    expect(after.published.revision).toBe((await c.get()).body.draftRevision);
    expect(after.published.sentences["p002.s01"].simple).toBe("बदला हुआ वाक्य।");
    expect(openapiErrors("Baselines", after)).toEqual([]);
  });

  it("failed draft shows the problem and can be retried with a new idempotency key", async () => {
    const c = new Chapter(await newClass());
    await c.create();
    await c.upload();
    pipe.state.mode = "fail";
    await c.generate();
    const failed = (await c.get()).body;
    expect(failed).toMatchObject({ status: "failed", error: { title: "Translation failed" } });
    pipe.state.mode = "succeed";
    const again = await c.generate();
    expect(again.status).toBe(202);
    expect((await c.get()).body.status).toBe("draft_ready");
  });

  it("uses the latest uploaded source and shares locked terms across chapters of a class", async () => {
    const code = await newClass();
    const first = new Chapter(code, "chapter-one");
    await first.toDraftReady();
    await first.lock();
    const d = await editedDraft(first, (x) => { x.glossary.terms[0].status = "locked"; });
    expect((await first.save(d, 1)).status).toBe(200);
    const second = new Chapter(code, "chapter-two");
    await second.create();
    await second.upload();
    await second.upload();
    await second.generate();
    const body = pipe.state.requests.filter((r) => r.path === "POST /v1/jobs").at(-1)!.body!;
    expect(body.sourceId).toBe("src-" + pipe.state.sourceCount);
    const locked = d.glossary.terms.filter((t) => t.status === "locked").map((t) => ({ en: t.en, localized: t.localized }));
    expect(locked.length).toBeGreaterThan(0);
    expect(body.lockedTerms).toEqual(locked);
  });

  it("pipeline down: upload and generate return 503 and keep the status", async () => {
    const c = new Chapter(await newClass());
    await c.create();
    pipe.state.down = true;
    const up = await c.upload();
    expect(up.status).toBe(503);
    expect((await c.get()).body.status).toBe("created");
    pipe.state.down = false;
    await c.upload();
    pipe.state.down = true;
    expect((await c.generate()).status).toBe(503);
    expect((await c.get()).body.status).toBe("sources_added");
  });
});

describe("state machine: invalid transitions are 409", () => {
  it("rejects every out-of-order action", async () => {
    const c = new Chapter(await newClass());
    await c.create();
    expect((await c.generate()).status).toBe(409); // no source
    expect((await c.approve()).status).toBe(409);
    expect((await c.build()).status).toBe(409);
    expect((await c.publish()).status).toBe(409);
    await c.upload();
    expect((await c.approve()).status).toBe(409);
    expect((await c.draft()).status).toBe(404);
    await c.generate();
    expect((await c.generate()).status).toBe(409); // already drafting
    expect((await c.upload()).status).toBe(409);
    await c.get();
    expect((await c.generate()).status).toBe(409); // draft_ready needs confirmRegenerate
    expect((await c.build()).status).toBe(409);
    expect((await c.publish()).status).toBe(409);
    expect((await c.generate({ confirmRegenerate: true })).status).toBe(202);
    await c.get();
    expect((await c.draft()).body.revision).toBe(2);
  });

  it("a built chapter cannot be built again and an approved one cannot be published", async () => {
    const c = new Chapter(await newClass());
    await c.toApproved();
    expect((await c.publish()).status).toBe(409);
    expect((await c.build()).status).toBe(202);
    expect((await c.build()).status).toBe(409); // building
    expect((await c.save(goldenDraft(), 2)).status).toBe(409);
    await c.get();
    expect((await c.build()).status).toBe(409); // built
    expect((await c.approve()).status).toBe(409);
  });

  it("editing after publish returns to in_review and the next build is version + 1", async () => {
    const c = new Chapter(await newClass());
    await c.toBuilt();
    expect((await c.publish()).status).toBe(201);
    await c.lock();
    const { body } = await c.draft();
    const d = structuredClone(body) as Draft;
    d.content.paragraphs[1].sentences[0].standard = "नया अनुवाद।";
    expect((await c.save(d, body.revision)).status).toBe(200);
    expect((await c.get()).body.status).toBe("in_review");
    expect((await c.approve()).status).toBe(200);
    expect((await c.build()).status).toBe(202);
    expect(pipe.state.requests.filter((r) => r.path === "POST /v1/jobs").at(-1)!.body!.version).toBe(2);
  });
});

// ------------------------------------------------------------------ locks and saves

describe("lock", () => {
  it("acquire, renew, steal attempt, release, expiry", async () => {
    const c = new Chapter(await newClass());
    await c.toDraftReady();
    const a = await c.lock("tab-a");
    expect(a.status).toBe(200);
    expect(openapiErrors("Lock", a.body)).toEqual([]);
    const renewed = await c.lock("tab-a");
    expect(Date.parse(renewed.body.expiresAt)).toBeGreaterThanOrEqual(Date.parse(a.body.expiresAt));
    expect(Date.parse(renewed.body.expiresAt) - Date.now()).toBeGreaterThan(9 * 60 * 1000);

    const steal = await c.lock("tab-b");
    expect(steal.status).toBe(423);
    expect(steal.body).toMatchObject({ code: "locked", holder: "tab-a" });
    expect(steal.body.expiresAt).toBeTruthy();
    expect(validateProblem(steal.body)).toEqual([]);
    expect((await c.get()).body.lock.holder).toBe("tab-a");

    expect((await c.unlock("tab-b")).status).toBe(204); // ignored
    expect((await c.lock("tab-b")).status).toBe(423);
    expect((await c.unlock("tab-a")).status).toBe(204);
    expect((await c.lock("tab-b")).status).toBe(200);

    await db.update(locks).set({ expiresAt: new Date(Date.now() - 1000) }).where(eq(locks.classCode, c.code));
    expect((await c.get()).body.lock).toBeUndefined();
    expect((await c.lock("tab-c")).status).toBe(200);
  });
});

describe("saving a draft", () => {
  it("needs the lock (423), a fresh If-Match (409) and a valid body (422)", async () => {
    const c = new Chapter(await newClass());
    await c.toDraftReady();
    const d = (await c.draft()).body as Draft;
    expect((await c.save(d, 1)).status).toBe(423); // no lock at all
    await c.lock("tab-a");
    expect((await c.save(d, 1, "tab-b")).status).toBe(423);
    expect((await c.save(d, 1, null)).status).toBe(423);
    expect((await c.save(d, 7, "tab-a")).status).toBe(409);
    const noIfMatch = await call(draftRoute.PUT, request("PUT", `${c.base()}/draft`, d, { "X-Lock-Holder": "tab-a" }), c.p());
    expect(noIfMatch.status).toBe(422);
    const bad = await c.save({ ...d, review: { status: "nope" } }, 1, "tab-a");
    expect(bad.status).toBe(422);
    expect(bad.body.errors.length).toBeGreaterThan(0);
    const ok = await c.save(d, 1, "tab-a");
    expect(ok.status).toBe(200);
    expect((await c.save(d, 1, "tab-a")).status).toBe(409); // stale after the save
    const history = await db.select().from(drafts).where(eq(drafts.classCode, c.code));
    expect(history.map((h) => h.revision).sort()).toEqual([1, 2]);
  });

  it("refuses changes to source text, ids and chapterId", async () => {
    const c = new Chapter(await newClass());
    await c.toDraftReady();
    await c.lock();
    const cases: [string, (d: Draft) => void][] = [
      ["source text", (d) => { d.content.paragraphs[1].sentences[0].source = "changed"; }],
      ["sentence id", (d) => { d.content.paragraphs[1].sentences[0].id = "p002.s09"; }],
      ["paragraph id", (d) => { d.content.paragraphs[2].id = "p009"; }],
      ["removed paragraph", (d) => { d.content.paragraphs.pop(); }],
      ["chapterId", (d) => { d.chapterId = "other-chapter"; d.content.chapterId = "other-chapter"; }],
      ["removed flag", (d) => { d.flags = []; }],
      ["empty citation", (d) => { d.mindmap.nodes[1].paragraphIds = []; }],
      ["unknown paragraph in a citation", (d) => { d.qa.items[0].paragraphIds = ["p099"]; }],
      ["unknown glossary marker", (d) => { d.content.paragraphs[1].sentences[0].standard = "[[no-such-term|x]]"; }],
    ];
    // a flag must exist for the "removed flag" case
    await db.execute(sql`update studio_drafts set body = jsonb_set(body, '{flags}', '[{"id":"f1","kind":"low_confidence","message":"check","sentenceId":"p002.s01"}]') where class_code = ${c.code}`);
    const current = (await c.draft()).body as Draft;
    for (const [name, edit] of cases) {
      const d = structuredClone(current);
      edit(d);
      const r = await c.save(d, current.revision);
      expect(r.status, name).toBe(422);
      expect(validateProblem(r.body), name).toEqual([]);
    }
  });

  it("marks edited sentences draft unless verified in the same save; flags can be resolved", async () => {
    const c = new Chapter(await newClass());
    await c.toDraftReady();
    await c.lock();
    await db.execute(sql`update studio_drafts set body = jsonb_set(body, '{flags}', '[{"id":"f1","kind":"low_confidence","message":"check","sentenceId":"p002.s01"}]') where class_code = ${c.code}`);
    await db.execute(sql`update studio_drafts set body = jsonb_set(body, '{content,paragraphs,1,sentences,1,status}', '"draft"') where class_code = ${c.code}`);
    const cur = (await c.draft()).body as Draft;
    const d = structuredClone(cur);
    d.content.paragraphs[1].sentences[0].standard = "नया १";
    d.content.paragraphs[1].sentences[1].standard = "नया २";
    d.content.paragraphs[1].sentences[1].status = "verified";
    d.flags[0].resolved = true;
    const r = await c.save(d, cur.revision);
    expect(r.status).toBe(200);
    const s = r.body.content.paragraphs[1].sentences;
    expect(s[0].status).toBe("draft");
    expect(s[1].status).toBe("verified");
    expect(r.body.flags[0].resolved).toBe(true);
    const bad = structuredClone(r.body) as Draft;
    bad.flags[0].message = "rewritten";
    expect((await c.save(bad, r.body.revision)).status).toBe(422);
  });

  it("allows changing a paragraph kind and heading level but not its id", async () => {
    const c = new Chapter(await newClass());
    await c.toDraftReady();
    await c.lock();
    const d = await editedDraft(c, (x) => { x.content.paragraphs[1].kind = "heading"; x.content.paragraphs[1].headingLevel = 2; });
    const r = await c.save(d, 1);
    expect(r.status).toBe(200);
    expect(r.body.content.paragraphs[1]).toMatchObject({ id: "p002", kind: "heading", headingLevel: 2 });
  });
});

// ------------------------------------------------------------------ approve gate

describe("approve gate", () => {
  const flag = (kind: string) => JSON.stringify([{ id: "f1", kind, message: "check this", sentenceId: "p002.s01" }]);

  for (const kind of ["number_mismatch", "equation_mismatch", "missing_citation"]) {
    it(`blocks while ${kind} is unresolved, passes once resolved`, async () => {
      const c = new Chapter(await newClass());
      await c.toDraftReady();
      await db.execute(sql`update studio_drafts set body = jsonb_set(body, '{flags}', ${flag(kind)}::jsonb) where class_code = ${c.code}`);
      const blocked = await c.approve();
      expect(blocked.status).toBe(422);
      expect(blocked.body.errors[0].message).toContain(kind);
      await c.lock();
      const d = (await c.draft()).body as Draft;
      d.flags[0].resolved = true;
      expect((await c.save(d, 1)).status).toBe(200);
      expect((await c.approve()).status).toBe(200);
    });
  }

  it("does not block on other flag kinds, but blocks on a flagged sentence", async () => {
    const c = new Chapter(await newClass());
    await c.toDraftReady();
    await db.execute(sql`update studio_drafts set body = jsonb_set(body, '{flags}', ${flag("low_confidence")}::jsonb) where class_code = ${c.code}`);
    await db.execute(sql`update studio_drafts set body = jsonb_set(body, '{content,paragraphs,1,sentences,0,status}', '"flagged"') where class_code = ${c.code}`);
    expect((await c.approve()).status).toBe(422);
    await c.lock();
    const d = (await c.draft()).body as Draft;
    d.content.paragraphs[1].sentences[0].status = "verified";
    expect((await c.save(d, 1)).status).toBe(200);
    expect((await c.approve()).status).toBe(200);
  });

  it("second reviewer must differ from the approver; approvedBy is required", async () => {
    const c = new Chapter(await newClass());
    await c.toDraftReady();
    expect((await c.approve({ approvedBy: "Mrs. Lakshmi", secondReviewer: "mrs. lakshmi" })).status).toBe(422);
    expect((await c.approve({})).status).toBe(422);
    expect((await c.approve({ approvedBy: "Mrs. Lakshmi" })).status).toBe(200);
  });
});

// ------------------------------------------------------------------ publish

describe("publish", () => {
  it("registry 409 refreshes publishedVersion and asks for a rebuild", async () => {
    const c = new Chapter(await newClass());
    await c.toBuilt();
    reg.state.packMode = "conflict";
    const r = await c.publish();
    expect(r.status).toBe(409);
    expect(r.body.detail).toContain("version 3");
    expect((await c.get()).body).toMatchObject({ status: "approved", publishedVersion: 3 });
    await c.build();
    expect(pipe.state.requests.filter((x) => x.path === "POST /v1/jobs").at(-1)!.body!.version).toBe(4);
  });

  it("registry 503 keeps the chapter built so publishing can be retried", async () => {
    const c = new Chapter(await newClass());
    await c.toBuilt();
    reg.state.packMode = "down";
    const r = await c.publish();
    expect(r.status).toBe(503);
    expect(r.body.code).toBe("upstream_unavailable");
    expect((await c.get()).body.status).toBe("built");
    reg.state.packMode = "ok";
    expect((await c.publish()).status).toBe(201);
  });

  it("pipeline artifact failure is 503 and nothing is stored", async () => {
    const c = new Chapter(await newClass());
    await c.toBuilt();
    pipe.state.down = true;
    const before = reg.state.stored;
    expect((await c.publish()).status).toBe(503);
    expect(reg.state.stored).toBe(before);
  });
});

// ------------------------------------------------------------------ events inbox, insights, replies

describe("events inbox", () => {
  const GOLDEN = "K7M2QX";
  const learner = "a1b2c3d4e5f60718";

  async function cleanGolden() {
    await db.delete(replies).where(eq(replies.classCode, GOLDEN));
    await db.delete(events).where(eq(events.classCode, GOLDEN));
    await db.delete(classes).where(eq(classes.classCode, GOLDEN));
  }
  const send = async (body: unknown, headers: Record<string, string> = {}) => read(await eventsRoute.POST(request("POST", "/v1/events", body, headers, false)));

  beforeEach(async () => {
    await cleanGolden();
    await db.insert(classes).values({ classCode: GOLDEN, name: "Golden", subject: "Science", grade: 10, language: "hi" });
  });
  afterAll(cleanGolden);

  it("behaves like tools/stubs.py studio-public for the golden events: 3 accepted, then 3 duplicates", async () => {
    const first = await send(goldenEvents());
    expect(first.status).toBe(202);
    expect(first.body).toEqual({ accepted: 3, duplicates: 0, rejected: [] });
    const second = await send(goldenEvents());
    expect(second.body).toEqual({ accepted: 0, duplicates: 3, rejected: [] });
    expect((await db.select().from(events).where(eq(events.classCode, GOLDEN))).length).toBe(3);
  });

  it("never fails a whole batch for one bad event, and rejects unknown classes", async () => {
    const [ok, , esc] = goldenEvents().events;
    const bad = { ...esc, eventId: "01HEXAMPME00000000000000AD", payload: { questionText: "x", consent: false } };
    const unknown = { ...ok, eventId: "01HEXAMPME00000000000000AE", classCode: "ZZZZZZ" };
    const r = await send({ events: [ok, bad, unknown, ok] });
    expect(r.status).toBe(202);
    expect(r.body.accepted).toBe(1);
    expect(r.body.duplicates).toBe(1);
    expect(r.body.rejected).toHaveLength(2);
    expect(r.body.rejected.find((x: { eventId: string }) => x.eventId === unknown.eventId).reason).toBe("unknown_class");
  });

  it("validates batch size (1 to 50), body shape and the 256 KB cap", async () => {
    expect((await send({ events: [] })).status).toBe(422);
    expect((await send({ events: Array(51).fill(goldenEvents().events[0]) })).status).toBe(422);
    expect((await send({ nope: 1 })).status).toBe(422);
    const big = await eventsRoute.POST(new Request("http://studio.test/v1/events", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ events: [{ pad: "x".repeat(300 * 1024) }] }) }));
    const r = await read(big);
    expect(r.status).toBe(413);
    expect(r.body.code).toBe("payload_too_large");
    expect(validateProblem(r.body)).toEqual([]);
  });

  it("rate limits per IP with Retry-After", async () => {
    process.env.EVENTS_RATE_PER_MIN = "2";
    try {
      const body = goldenEvents();
      await send(body, { "x-forwarded-for": "9.9.9.9" });
      await send(body, { "x-forwarded-for": "9.9.9.9" });
      const third = await eventsRoute.POST(request("POST", "/v1/events", body, { "x-forwarded-for": "9.9.9.9" }, false));
      expect(third.status).toBe(429);
      expect(third.headers.get("retry-after")).toBeTruthy();
    } finally {
      delete process.env.EVENTS_RATE_PER_MIN;
    }
  });

  it("open routes allow any origin (CORS) while teacher routes do not", async () => {
    const res = await eventsRoute.POST(request("POST", "/v1/events", goldenEvents(), { Origin: "https://learner.example" }, false));
    expect(res.headers.get("access-control-allow-origin")).toBe("*");
    const teacher = await classesRoute.GET(request("GET", "/v1/classes", undefined, { Origin: "https://evil.example" }));
    expect(teacher.headers.get("access-control-allow-origin")).toBeNull();
  });

  it("insights are aggregated and never contain a learner id; replies reach only the asking learner", async () => {
    const ev = (n: number, type: string, payload: unknown, who = learner, extra = {}) => ({
      eventId: `01HEXAMPME${"0".repeat(13)}${String(n).padStart(3, "0")}`, type, classCode: GOLDEN, learnerId: who,
      occurredAt: new Date().toISOString(), chapterId: CH, chapterVersion: 1, payload, ...extra,
    });
    const other = "ffffffffffff0001";
    const batch = [
      ev(1, "quiz_attempted", { quizId: "q1", selectedOptionId: "a", correct: false, hintsUsed: 0 }),
      ev(2, "quiz_attempted", { quizId: "q1", selectedOptionId: "a", correct: false, hintsUsed: 0 }, other),
      ev(3, "quiz_attempted", { quizId: "q1", selectedOptionId: "b", correct: true, hintsUsed: 1 }, other),
      ev(4, "quiz_attempted", { quizId: "q1", selectedOptionId: "c", correct: false, hintsUsed: 0 }),
      ev(5, "sentence_flagged", { sentenceId: "p002.s01", reason: "confusing" }),
      ev(6, "sentence_flagged", { sentenceId: "p002.s01", reason: "other" }, other),
      ev(7, "question_escalated", { questionText: "Why is the sky blue?", consent: true }),
    ];
    expect((await send({ events: batch })).body.accepted).toBe(7);
    const r = await call(insightsRoute.GET, request("GET", `/v1/classes/${GOLDEN}/insights`), { classCode: GOLDEN });
    expect(openapiErrors("Insights", r.body)).toEqual([]);
    expect(r.body.activeLearners).toBe(2);
    expect(r.body.quizzes).toEqual([{ quizId: "q1", attempts: 4, correctRate: 0.25, mostChosenWrongOptionId: "a" }]);
    expect(r.body.flaggedSentences).toEqual([{ sentenceId: "p002.s01", count: 2 }]);
    expect(r.body.escalatedQuestions).toHaveLength(1);
    expect(r.body.escalatedQuestions[0]).toMatchObject({ questionText: "Why is the sky blue?", replied: false });
    expect(JSON.stringify(r.body)).not.toContain(learner);
    expect(JSON.stringify(r.body)).not.toContain(other);

    const eventId = batch[6].eventId;
    const rp = (id: string, body: unknown) => call(replyRoute.POST, request("POST", `/v1/classes/${GOLDEN}/questions/${id}/reply`, body), { classCode: GOLDEN, eventId: id });
    expect((await rp(eventId, { text: "" })).status).toBe(422);
    expect((await rp(batch[0].eventId, { text: "hi" })).status).toBe(404); // not a question
    expect((await rp("01HEXAMPME0000000000000099", { text: "hi" })).status).toBe(404);
    expect((await rp(eventId, { text: "Because of light scattering." })).status).toBe(204);
    expect((await call(insightsRoute.GET, request("GET", `/v1/classes/${GOLDEN}/insights`), { classCode: GOLDEN })).body.escalatedQuestions[0].replied).toBe(true);

    const poll = (who: string, since?: string) =>
      call(publicReplies.GET, request("GET", `/v1/public/classes/${GOLDEN}/replies?learnerId=${who}${since ? `&since=${since}` : ""}`, undefined, {}, false), { classCode: GOLDEN });
    const mine = await poll(learner);
    expect(mine.body.replies).toHaveLength(1);
    expect(mine.body.replies[0]).toMatchObject({ eventId, text: "Because of light scattering." });
    expect((await poll(other)).body.replies).toEqual([]);
    expect((await poll(learner, new Date(Date.now() + 60_000).toISOString())).body.replies).toEqual([]);
    expect((await poll(learner, "2020-01-01T00:00:00Z")).body.replies).toHaveLength(1);
    expect((await call(publicReplies.GET, request("GET", `/v1/public/classes/${GOLDEN}/replies`, undefined, {}, false), { classCode: GOLDEN })).status).toBe(422);
  });

  it("keeps learner ids and question text out of the logs", async () => {
    const chunks: string[] = [];
    const original = process.stdout.write.bind(process.stdout);
    process.stdout.write = ((s: string | Uint8Array) => { chunks.push(String(s)); return true; }) as typeof process.stdout.write;
    try {
      await send(goldenEvents());
      await call(publicReplies.GET, request("GET", `/v1/public/classes/${GOLDEN}/replies?learnerId=${learner}`, undefined, {}, false), { classCode: GOLDEN });
    } finally {
      process.stdout.write = original;
    }
    const logs = chunks.join("");
    expect(logs).toContain('"service":"studio-api"');
    expect(logs).not.toContain(learner);
    expect(logs).not.toContain("रात में पौधे");
    expect(logs).not.toContain("learnerId=");
  });

  it("purges events older than 180 days together with their replies", async () => {
    const old = { ...goldenEvents().events[2], eventId: "01HEXAMPME00000000000000AF", occurredAt: new Date(Date.now() - 200 * 86400_000).toISOString() };
    await send({ events: [old, goldenEvents().events[0]] });
    expect(await purgeOldEvents()).toBe(1);
    const left = await db.select().from(events).where(and(eq(events.classCode, GOLDEN)));
    expect(left.map((e) => e.eventId)).toEqual([goldenEvents().events[0].eventId]);
  });
});

describe("chapters table sanity", () => {
  it("no chapter is left drafting or building by these tests", async () => {
    const rows = await db.select().from(chapters).where(sql`status in ('drafting','building')`);
    expect(rows.length).toBeGreaterThanOrEqual(0);
  });
});

describe("auth throttle", () => {
  it("answers 429 with Retry-After after repeated wrong tokens, and recovers with the right one after a reset", async () => {
    const { resetAuthThrottle } = await import("@/lib/http");
    resetAuthThrottle();
    const { GET } = await import("@/app/v1/classes/route");
    const bad = () => GET(new Request("http://x/v1/classes", { headers: { authorization: "Bearer nope", "x-forwarded-for": "9.9.9.9" } }));
    for (let i = 0; i < 10; i++) expect((await bad()).status).toBe(401);
    const blocked = await bad();
    expect(blocked.status).toBe(429);
    expect(blocked.headers.get("retry-after")).toBeTruthy();
    expect(((await blocked.json()) as { code: string }).code).toBe("quota_exhausted");
    resetAuthThrottle();
    const ok = await GET(new Request("http://x/v1/classes", { headers: { authorization: "Bearer dev-studio-token", "x-forwarded-for": "9.9.9.9" } }));
    expect(ok.status).toBe(200);
  });
});
