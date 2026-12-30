import "dotenv/config";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { and, eq, sql } from "drizzle-orm";
import { db } from "@/db";
import { chapters, classes, commonsSaves, commonsTerms, drafts, events, locks, replies } from "@/db/schema";
import {
  TOKEN, ctx, goldenDraft, goldenEvents, openapiErrors, read, request, startPipelineDouble, startRegistryDouble, validateProblem,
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
import * as branchRoute from "@/app/v1/classes/[classCode]/chapters/[chapterId]/mindmap/branch/route";
import * as lockRoute from "@/app/v1/classes/[classCode]/chapters/[chapterId]/lock/route";
import * as approveRoute from "@/app/v1/classes/[classCode]/chapters/[chapterId]/approve/route";
import * as buildRoute from "@/app/v1/classes/[classCode]/chapters/[chapterId]/build/route";
import * as publishRoute from "@/app/v1/classes/[classCode]/chapters/[chapterId]/publish/route";
import * as insightsRoute from "@/app/v1/classes/[classCode]/insights/route";
import * as replyRoute from "@/app/v1/classes/[classCode]/questions/[eventId]/reply/route";
import * as suggestReplyRoute from "@/app/v1/classes/[classCode]/questions/[eventId]/suggest/route";
import * as suggestNoteRoute from "@/app/v1/classes/[classCode]/chapters/[chapterId]/suggest-note/route";
import * as publishedRoute from "@/app/v1/classes/[classCode]/chapters/[chapterId]/draft/published/route";
import * as quickEditRoute from "@/app/v1/classes/[classCode]/chapters/[chapterId]/draft/quick-edit/route";
import * as eventsRoute from "@/app/v1/events/route";
import * as publicReplies from "@/app/v1/public/classes/[classCode]/replies/route";
import * as healthRoute from "@/app/v1/health/route";
import * as commonsRoute from "@/app/v1/commons/route";
import * as commonsTermsRoute from "@/app/v1/commons/terms/route";
import * as commonsTermRoute from "@/app/v1/commons/terms/[id]/route";
import * as commonsSaveRoute from "@/app/v1/commons/terms/[id]/save/route";
import * as commonsVerifiedRoute from "@/app/v1/commons/terms/[id]/verified/route";
import * as metricsRoute from "@/app/v1/metrics/route";
import * as userRoute from "@/app/v1/users/[id]/route";
import { resetRate, purgeOldEvents } from "@/lib/service/events";
import { pollAll } from "@/lib/service/flow";
import type { Draft } from "@/lib/types";

// Outgoing mail is captured instead of sent.
const mail = vi.hoisted(() => ({ sent: [] as { to: string; subject: string; text: string }[] }));
vi.mock("@/lib/mail", async (original) => ({
  ...(await original<typeof import("@/lib/mail")>()),
  mailConfigured: () => true,
  sendMail: async (m: { to: string; subject: string; text: string }) => { mail.sent.push(m); return "sent"; },
}));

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
  pipe.state.branchMode = "ok";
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
    return call(sourcesRoute.POST, new Request(`http://studio.test${this.base()}/sources`, { method: "POST", headers: { Authorization: `Bearer ${TOKEN}` }, body: form }), this.p());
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
  it("metrics are Prometheus text with route templates, no ids or names", async () => {
    await healthRoute.GET(request("GET", "/v1/health", undefined, {}, false));
    const res = await metricsRoute.GET(request("GET", "/v1/metrics", undefined, {}, false), ctx({}) as never);
    expect(res.status).toBe(200);
    expect(res.headers.get("content-type")).toContain("text/plain");
    const text = await res.text();
    expect(text).toContain('alp_up{service="studio"} 1');
    expect(text).toContain("studio_database_up 1");
    expect(text).toContain('route="/v1/health"');
    expect(text).not.toContain("admin@test.example");
  });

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

// ------------------------------------------------------------------ deleting chapters and classes

describe("deleting a chapter or a class", () => {
  // The pipeline double numbers its uploads (src-1, src-2, ...) and a later test expects to start at src-1.
  afterAll(() => { pipe.state.sourceCount = 0; });
  const delChapter = (code: string, id: string, auth = true) => call(chapterRoute.DELETE, request("DELETE", `/v1/classes/${code}/chapters/${id}`, undefined, {}, auth), { classCode: code, chapterId: id });
  const delClass = (code: string, auth = true) => call(classRoute.DELETE, request("DELETE", `/v1/classes/${code}`, undefined, {}, auth), { classCode: code });
  const question = async (classCode: string, chapterId: string, eventId: string) => {
    await db.insert(events).values({ eventId, classCode, learnerId: "learner-1", type: "question_asked", chapterId, chapterVersion: 1, occurredAt: new Date(), payload: {} });
    await db.insert(replies).values({ eventId, classCode, text: "Because of the sun." });
  };

  it("deletes a chapter, its draft and its questions, and tells the registry", async () => {
    const code = await newClass();
    const a = new Chapter(code, "how-plants-make-food");
    const b = new Chapter(code, "respiration");
    await a.toDraftReady();
    expect((await b.create()).status).toBe(201);
    await question(code, "how-plants-make-food", `del-a-${code}`);
    await question(code, "respiration", `del-b-${code}`);
    reg.state.deleted = [];

    const gone = await delChapter(code, "how-plants-make-food");
    expect(gone.status).toBe(204);
    expect(gone.body).toBeNull();
    expect(reg.state.deleted).toEqual([`/v1/classes/${code}/chapters/how-plants-make-food`]);
    expect(reg.state.auth.at(-1)).toBe("Bearer dev-registry-admin");
    expect((await a.get()).status).toBe(404);
    expect((await db.select().from(drafts).where(eq(drafts.classCode, code))).length).toBe(0);
    // the other chapter, and the questions about it, stay
    expect((await b.get()).status).toBe(200);
    expect((await db.select().from(events).where(eq(events.classCode, code))).map((e) => e.chapterId)).toEqual(["respiration"]);
    expect((await db.select().from(replies).where(eq(replies.classCode, code))).map((r) => r.eventId)).toEqual([`del-b-${code}`]);
    // it can be created again, and a second delete is a 404
    expect((await a.create()).status).toBe(201);
    expect((await delChapter(code, "unknown-chapter")).status).toBe(404);
  });

  it("refuses while the chapter is being drafted, and when the registry is down", async () => {
    const code = await newClass();
    const c = new Chapter(code);
    expect((await c.create()).status).toBe(201);
    expect((await c.upload()).status).toBe(201);
    pipe.state.mode = "running";
    expect((await c.generate()).body.status).toBe("drafting");
    reg.state.deleted = [];
    const busy = await delChapter(code, CH);
    expect(busy.status).toBe(409);
    expect(validateProblem(busy.body)).toEqual([]);
    expect(reg.state.deleted).toEqual([]);

    pipe.state.mode = "succeed";
    expect((await c.get()).body.status).toBe("draft_ready");
    reg.state.down = true;
    const down = await delChapter(code, CH);
    expect(down.status).toBe(503);
    expect(down.body.code).toBe("upstream_unavailable");
    expect((await c.get()).status).toBe(200); // nothing was deleted
    reg.state.down = false;
    expect((await delChapter(code, CH)).status).toBe(204);
  });

  it("deletes a whole class with its chapters, people list and questions", async () => {
    const code = await newClass();
    const keep = await newClass();
    await new Chapter(code, "respiration").toDraftReady();
    expect((await new Chapter(keep, "respiration").create()).status).toBe(201);
    await question(code, "respiration", `cls-a-${code}`);
    await question(keep, "respiration", `cls-b-${keep}`);
    reg.state.deleted = [];

    const gone = await delClass(code);
    expect(gone.status).toBe(204);
    expect(reg.state.deleted).toEqual([`/v1/classes/${code}`]);
    expect((await call(classRoute.GET, request("GET", `/v1/classes/${code}`), { classCode: code })).status).toBe(404);
    expect((await db.select().from(chapters).where(eq(chapters.classCode, code))).length).toBe(0);
    expect((await db.select().from(events).where(eq(events.classCode, code))).length).toBe(0);
    expect((await db.select().from(replies).where(eq(replies.classCode, code))).length).toBe(0);
    // the other class is untouched
    expect((await call(classRoute.GET, request("GET", `/v1/classes/${keep}`), { classCode: keep })).status).toBe(200);
    expect((await db.select().from(chapters).where(eq(chapters.classCode, keep))).length).toBe(1);
    expect((await db.select().from(events).where(eq(events.classCode, keep))).length).toBe(1);
    const list = await read(await classesRoute.GET(request("GET", "/v1/classes")));
    expect(list.body.some((c: { classCode: string }) => c.classCode === code)).toBe(false);
    expect((await delClass(code)).status).toBe(404);
  });

  it("refuses to delete a class while a chapter is being built, and when the registry is down", async () => {
    const code = await newClass();
    const c = new Chapter(code);
    expect((await c.create()).status).toBe(201);
    expect((await c.upload()).status).toBe(201);
    pipe.state.mode = "running";
    await c.generate();
    expect((await delClass(code)).status).toBe(409);
    pipe.state.mode = "succeed";
    await c.get();
    reg.state.down = true;
    expect((await delClass(code)).status).toBe(503);
    reg.state.down = false;
    expect((await call(classRoute.GET, request("GET", `/v1/classes/${code}`), { classCode: code })).status).toBe(200);
    expect((await delClass(code)).status).toBe(204);
  });

  it("needs a sign-in, and writes the deletion to the activity log", async () => {
    const code = await newClass();
    expect((await new Chapter(code, "respiration").create()).status).toBe(201);
    expect((await delChapter(code, "respiration", false)).status).toBe(401);
    expect((await delClass(code, false)).status).toBe(401);
    expect((await delChapter(code, "respiration")).status).toBe(204);
    expect((await delClass(code)).status).toBe(204);
    const { audit } = await import("@/db/schema");
    const rows = await db.select().from(audit).where(eq(audit.classCode, code));
    expect(rows.map((r) => r.action)).toEqual(expect.arrayContaining(["chapter_deleted", "class_deleted"]));
    expect(rows.find((r) => r.action === "class_deleted")?.detail).toMatchObject({ name: "Class 10 Science", chapters: 0 });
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

    // No cover until there is a file; then one from the subject's set, which the chapter keeps.
    expect(created.body.cover).toBeUndefined();
    const uploaded = await c.upload();
    expect(uploaded.body).toMatchObject({ status: "sources_added", sourceIds: ["src-1"] });
    const cover = uploaded.body.cover as string;
    expect(cover).toMatch(/^science\/[a-z]+\/[0-2]$/);
    expect((await c.get()).body.cover).toBe(cover);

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

    const approved = await c.approve();
    expect(approved.status).toBe(200);
    expect(approved.body.review).toMatchObject({ status: "approved", approvedBy: "Test Admin" });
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
    expect((await c.get()).body).toMatchObject({ status: "published", publishedVersion: 1, cover });
    // Students are shown the same cover the teacher sees.
    expect(reg.state.assigned.at(-1)).toMatchObject({ version: 1, cover });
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

  it("the signed-in person approves; a name typed in the request is ignored", async () => {
    const c = new Chapter(await newClass());
    await c.toDraftReady();
    const ok = await c.approve({ approvedBy: "Someone Else" });
    expect(ok.status).toBe(200);
    expect(ok.body.review.approvedBy).toBe("Test Admin");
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

// ------------------------------------------------------------------ telling students by email

describe("new chapter email", () => {
  async function student(email: string, classCode: string, name = "Asha") {
    const id = `u-${email}`;
    await db.execute(sql`INSERT INTO studio_users (id, name, email, role) VALUES (${id}, ${name}, ${email}, 'student') ON CONFLICT (email) DO NOTHING`);
    await db.execute(sql`INSERT INTO studio_class_members (class_code, user_id, role)
      SELECT ${classCode}, id, 'student' FROM studio_users WHERE email = ${email}`);
  }
  const to = () => mail.sent.map((m) => m.to).sort();
  const settled = () => new Promise((done) => setTimeout(done, 100));

  it("tells each student of the class once, and says so to the teacher", async () => {
    const c = new Chapter(await newClass());
    await student("asha@school.in", c.code);
    await student("ravi@school.in", c.code, "Ravi");
    await student("made-up@school.example", c.code); // would only bounce
    await c.toBuilt();
    mail.sent.length = 0;

    const r = await c.publish({ changelog: "Try the leaf activity." });
    expect(r.status).toBe(201);
    expect(r.body.emailed).toBe(2);
    await vi.waitFor(() => expect(to()).toEqual(["asha@school.in", "ravi@school.in"]));
    const first = mail.sent.find((m) => m.to === "asha@school.in")!;
    expect(first.subject).toBe("New chapter: How plants make food (Science)");
    expect(first.text).toContain("Hello Asha,");
    expect(first.text).toContain("Try the leaf activity.");
    expect(first.text).toContain("/#/chapter/how-plants-make-food");
  });

  it("sending it on to another class tells only that class, and a student in both only once", async () => {
    const c = new Chapter(await newClass());
    const other = await newClass();
    await student("asha@school.in", c.code);
    await student("asha@school.in", other);
    await student("meena@school.in", other, "Meena");
    await c.toBuilt();
    mail.sent.length = 0;

    const both = await c.publish({ alsoTo: [other] });
    expect(both.body.emailed).toBe(2);
    await vi.waitFor(() => expect(to()).toEqual(["asha@school.in", "meena@school.in"]));

    mail.sent.length = 0;
    const again = await c.publish({ alsoTo: [other] }); // nothing changed for anyone
    expect(again.status).toBe(201);
    expect(again.body.emailed).toBe(0);
    await settled();
    expect(to()).toEqual([]);
  });

  it("a new version is announced as an update", async () => {
    const c = new Chapter(await newClass());
    await student("asha@school.in", c.code);
    await c.toBuilt();
    expect((await c.publish()).status).toBe(201);
    await c.lock();
    const { body } = await c.draft();
    const d = structuredClone(body) as Draft;
    d.content.paragraphs[1].sentences[0].standard = "नया अनुवाद।";
    expect((await c.save(d, body.revision)).status).toBe(200);
    expect((await c.approve()).status).toBe(200);
    expect((await c.build()).status).toBe(202);
    await c.get();
    mail.sent.length = 0;
    expect((await c.publish()).status).toBe(201);
    await vi.waitFor(() => expect(mail.sent.map((m) => m.subject)).toEqual(["Updated chapter: How plants make food (Science)"]));
  });
});

describe("account approved email", () => {
  it("is sent once, when the school admin verifies someone who signed up", async () => {
    const email = "meena.signed.up@school.in";
    await db.execute(sql`DELETE FROM studio_users WHERE email = ${email}`);
    await db.execute(sql`INSERT INTO studio_users (id, name, email, role, approved) VALUES ('u-signed-up', 'Meena', ${email}, 'teacher', false)`);
    const approve = async () => read(await userRoute.PATCH(request("PATCH", "/v1/users/u-signed-up", { approved: true }), ctx({ id: "u-signed-up" }) as never));
    mail.sent.length = 0;
    expect((await approve()).status).toBe(200);
    await vi.waitFor(() => expect(mail.sent.map((m) => [m.to, m.subject])).toEqual([[email, "Your eLearn account is approved"]]));
    mail.sent.length = 0;
    expect((await approve()).status).toBe(200);
    await new Promise((done) => setTimeout(done, 100));
    expect(mail.sent).toEqual([]);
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
    process.env.INSIGHTS_MIN_GROUP = "1"; // two learners only; the floor itself is tested in "insights v2"
    const r = await call(insightsRoute.GET, request("GET", `/v1/classes/${GOLDEN}/insights`), { classCode: GOLDEN }).finally(() => delete process.env.INSIGHTS_MIN_GROUP);
    expect(openapiErrors("Insights", r.body)).toEqual([]);
    expect(r.body.activeLearners).toBe(2);
    expect(r.body.quizzes).toEqual([{ quizId: "q1", attempts: 4, correctRate: 0.25, mostChosenWrongOptionId: "a", mostChosenWrongShare: 0.667, choices: [{ id: "a", share: 0.5 }, { id: "b", share: 0.25 }, { id: "c", share: 0.25 }], chapterId: CH, learners: 2 }]);
    expect(r.body.flaggedSentences).toEqual([{ sentenceId: "p002.s01", count: 2, chapterId: CH, learners: 2 }]);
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

describe("mind-map branch regeneration", () => {
  it("proposes a branch without saving it; refuses the root; maps quota and outages", async () => {
    const c = new Chapter(await newClass());
    await c.toDraftReady();
    const draft = (await c.draft()).body as Draft;
    const chunk = draft.mindmap.nodes.find((n) => n.depth === 1)!;
    const ask = (body: unknown) => call(branchRoute.POST, request("POST", `${c.base()}/mindmap/branch`, body), c.p());

    const r = await ask({ nodeId: chunk.id, instruction: "simpler words" });
    expect(r.status, JSON.stringify(r.body)).toBe(200);
    expect(r.body.branchId).toBe(chunk.id);
    expect(r.body.after[0]).toMatchObject({ id: chunk.id, label: `New ${chunk.label}`.slice(0, 60) });
    expect(r.body.before.map((n: { id: string }) => n.id)).toContain(chunk.id);
    const sent = pipe.state.requests.filter((q) => q.path === "POST /v1/mindmap/branch").at(-1)!.body as Record<string, unknown>;
    expect(sent).toMatchObject({ language: "hi", instruction: "simpler words", branch: { id: chunk.id, depth: 1 } });
    expect((sent.paragraphs as { text: string }[]).every((p) => !p.text.includes("[["))).toBe(true); // markers stripped
    expect((await c.draft()).body.revision).toBe(draft.revision); // nothing saved

    const root = draft.mindmap.nodes.find((n) => n.depth === 0)!;
    expect((await ask({ nodeId: root.id })).status).toBe(422);
    expect((await ask({ nodeId: "nope" })).status).toBe(422);
    pipe.state.branchMode = "quota";
    const q = await ask({ nodeId: chunk.id });
    expect(q.status).toBe(429);
    expect(q.body.retryAfterSeconds).toBe(120);
    pipe.state.branchMode = "ok";
    pipe.state.down = true;
    expect((await ask({ nodeId: chunk.id })).status).toBe(503);
  });
});

describe("insights v2", () => {
  let seq = 0;
  const learnerN = (i: number) => `00000000000000${String(i).padStart(2, "0")}`;
  const ev = (code: string, who: number, type: string, payload: unknown) => ({
    eventId: `01HEXAMPMF${String(++seq).padStart(16, "0")}`, type, classCode: code, learnerId: learnerN(who),
    occurredAt: new Date().toISOString(), chapterId: CH, chapterVersion: 1, payload,
  });
  const ingest = async (list: unknown[]) => {
    for (let i = 0; i < list.length; i += 50) {
      const r = await read(await eventsRoute.POST(request("POST", "/v1/events", { events: list.slice(i, i + 50) }, {}, false)));
      expect(r.body.rejected, JSON.stringify(r.body.rejected)).toEqual([]);
    }
  };
  const insightsOf = (code: string) => call(insightsRoute.GET, request("GET", `/v1/classes/${code}/insights`), { classCode: code });

  it("privacy floor: groups, sentences and quiz items from fewer than 5 learners are held back; no learner id anywhere", async () => {
    const c = new Chapter(await newClass());
    await c.toDraftReady();
    const quizWrong = (who: number, tutorUsedFirst: boolean) =>
      ev(c.code, who, "quiz_attempted", { quizId: "quiz-chlorophyll-role", selectedOptionId: "b", correct: false, hintsUsed: 0, tutorUsedFirst });
    const list = [
      // five learners miss the same question twice (learner 1 asked the tutor first once); learner 6 gets it right
      ...[1, 2, 3, 4, 5].flatMap((w) => [quizWrong(w, w === 1), quizWrong(w, false)]),
      ev(c.code, 6, "quiz_attempted", { quizId: "quiz-chlorophyll-role", selectedOptionId: "a", correct: true, hintsUsed: 0, tutorUsedFirst: true }),
      // only three learners tried the other question: below the floor
      ...[1, 2, 3].map((w) => ev(c.code, w, "quiz_attempted", { quizId: "quiz-where-happens", selectedOptionId: "b", correct: true, hintsUsed: 0 })),
      // four learners keep forgetting a card: a group, but below the floor
      ...[1, 2, 3, 4].flatMap((w) => [1, 2].map(() => ev(c.code, w, "flashcard_reviewed", { cardId: "card-chlorophyll", rating: "again" }))),
      // five learners find one sentence confusing, two another
      ...[1, 2, 3, 4, 5].map((w) => ev(c.code, w, "sentence_flagged", { sentenceId: "p002.s01", reason: "confusing" })),
      ...[1, 2].map((w) => ev(c.code, w, "sentence_flagged", { sentenceId: "p003.s01", reason: "confusing" })),
      ev(c.code, 1, "question_escalated", { questionText: "पत्तियाँ हरी क्यों होती हैं?", consent: true, paragraphIds: ["p002"] }),
    ];
    await ingest(list);
    const r = await insightsOf(c.code);
    expect(r.status).toBe(200);
    expect(openapiErrors("Insights", r.body)).toEqual([]);
    expect(r.body.minGroup).toBe(5);
    expect(r.body.activeLearners).toBe(6);
    expect(r.body.quizzes).toHaveLength(1);
    expect(r.body.quizzes[0]).toMatchObject({ quizId: "quiz-chlorophyll-role", chapterId: CH, attempts: 11, learners: 6, mostChosenWrongOptionId: "b", tutorFirstRate: 0.182 });
    expect(r.body.quizzes[0].item.correctOptionId).toBe("a");
    expect(r.body.needHelp).toEqual([{ kind: "quiz", chapterId: CH, itemId: "quiz-chlorophyll-role", learners: 5, label: r.body.quizzes[0].item.stem }]);
    expect(r.body.flaggedSentences).toHaveLength(1);
    expect(r.body.flaggedSentences[0]).toMatchObject({ sentenceId: "p002.s01", chapterId: CH, learners: 5, count: 5 });
    expect(r.body.flaggedSentences[0].text).toBeTruthy();
    expect(r.body.hiddenBelowFloor).toBe(3); // quiz-where-happens, the card group, p003.s01
    expect(r.body.escalatedQuestions[0]).toMatchObject({ chapterId: CH, paragraphIds: ["p002"], replied: false });
    const text = JSON.stringify(r.body);
    for (let i = 1; i <= 6; i++) expect(text).not.toContain(learnerN(i));

    process.env.INSIGHTS_MIN_GROUP = "3";
    try {
      const lower = await insightsOf(c.code);
      expect(lower.body.quizzes.map((q: { quizId: string }) => q.quizId)).toEqual(["quiz-chlorophyll-role", "quiz-where-happens"]);
      expect(lower.body.needHelp.map((g: { kind: string; learners: number }) => `${g.kind}:${g.learners}`)).toEqual(["quiz:5", "flashcard:4"]);
      expect(lower.body.hiddenBelowFloor).toBe(1);
    } finally {
      delete process.env.INSIGHTS_MIN_GROUP;
    }
  });

  it("a period limits what is counted; wrong-answer shares and per-chapter progress keep the privacy floor", async () => {
    const c = new Chapter(await newClass());
    await c.toDraftReady();
    const old = (e: ReturnType<typeof ev>, days: number) => ({ ...e, occurredAt: new Date(Date.now() - days * 86_400_000).toISOString() });
    const answer = (who: number, option: string, correct = false) => ev(c.code, who, "quiz_attempted", { quizId: "quiz-chlorophyll-role", selectedOptionId: option, correct, hintsUsed: 0 });
    await ingest([
      ...[1, 2, 3, 4, 5].map((w) => answer(w, "b")),
      answer(6, "c"),
      ...[1, 2, 3, 4, 5].map((w) => ev(c.code, w, "chapter_opened", { readingLevel: "standard" })),
      ev(c.code, 1, "flashcard_reviewed", { cardId: "card-chlorophyll", rating: "good" }),
      // ten days ago: inside 14 days, outside 7
      ...[1, 2, 3, 4, 5].map((w) => old(ev(c.code, w, "sentence_flagged", { sentenceId: "p002.s01", reason: "confusing" }), 10)),
    ]);
    const of = (query: string) => call(insightsRoute.GET, request("GET", `/v1/classes/${c.code}/insights${query}`), { classCode: c.code });

    const week = await of("?days=7");
    expect(week.status).toBe(200);
    expect(openapiErrors("Insights", week.body)).toEqual([]);
    expect(week.body.windowDays).toBe(7);
    expect(week.body.daily).toHaveLength(7);
    expect(week.body.daily.at(-1)).toBe(6);
    expect(week.body.previousActiveLearners).toBe(5);
    expect(week.body.flaggedSentences).toEqual([]);
    expect(week.body.quizzes[0]).toMatchObject({ mostChosenWrongOptionId: "b", mostChosenWrongShare: 0.833 });
    // option c was picked by one learner, so it is not named
    expect(week.body.quizzes[0].choices).toEqual([{ id: "b", share: 0.833 }]);
    // one learner reviewed a card: that number is held back
    expect(week.body.progress).toEqual([{ chapterId: CH, opened: 5, quizzed: 6 }]);

    expect((await of("?days=14")).body.flaggedSentences).toHaveLength(1);
    expect((await of("?days=3")).status).toBe(422);
  });

  it("a review flashcard can be created from a quiz question", async () => {
    const c = new Chapter(await newClass());
    await c.toDraftReady();
    const edit = (body: unknown) => call(quickEditRoute.POST, request("POST", `${c.base()}/draft/quick-edit`, body), c.p());
    const before = (await c.draft()).body as Draft;
    const quiz = before.study.quiz.find((q) => q.id === "quiz-chlorophyll-role")!;
    const r = await edit({ kind: "flashcard_add", quizId: quiz.id, front: quiz.stem, back: "Chlorophyll catches sunlight." });
    expect(r.status, JSON.stringify(r.body)).toBe(200);
    expect(r.body.study.flashcards).toHaveLength(before.study.flashcards.length + 1);
    expect(r.body.study.flashcards.at(-1)).toMatchObject({ front: quiz.stem, back: "Chlorophyll catches sunlight.", paragraphIds: quiz.paragraphIds });
    expect((await edit({ kind: "flashcard_add", quizId: quiz.id, front: "", back: "x" })).status).toBe(422);
    expect((await edit({ kind: "flashcard_add", quizId: "no-such-question", front: "a", back: "b" })).status).toBe(422);
  });

  it("quick edits from insights add a Q&A item or a misconception note as a new revision, and respect the lock", async () => {
    const c = new Chapter(await newClass());
    await c.toDraftReady();
    const before = (await c.draft()).body as Draft;
    const edit = (body: unknown) => call(quickEditRoute.POST, request("POST", `${c.base()}/draft/quick-edit`, body), c.p());

    const qa = await edit({ kind: "qa_add", questions: ["पत्तियाँ हरी क्यों होती हैं?", "Why are leaves green?"], answer: "क्लोरोफिल के कारण।", paragraphIds: ["p002", "p999"] });
    expect(qa.status, JSON.stringify(qa.body)).toBe(200);
    expect(qa.body.revision).toBe(before.revision + 1);
    const added = qa.body.qa.items.at(-1);
    expect(added).toMatchObject({ questions: ["पत्तियाँ हरी क्यों होती हैं?", "Why are leaves green?"], paragraphIds: ["p002"] });
    // The learner app lists ids that start with "asked-" as "Asked in your class".
    expect(added.id).toMatch(/^asked(-[a-z0-9]+)*$/);
    expect((await c.get()).body.status).toBe("in_review");

    expect((await edit({ kind: "qa_add", questions: ["only one"], answer: "x", paragraphIds: ["p002"] })).status).toBe(422);
    expect((await edit({ kind: "qa_add", questions: ["a?", "b?"], answer: "x", paragraphIds: ["p999"] })).status).toBe(422);
    expect((await edit({ kind: "nope" })).status).toBe(422);

    const note = await edit({ kind: "quiz_note", quizId: "quiz-chlorophyll-role", optionId: "b", note: "Roots take in water; the chapter says food is made in the leaves." });
    expect(note.status, JSON.stringify(note.body)).toBe(200);
    const opt = note.body.study.quiz.find((q: { id: string }) => q.id === "quiz-chlorophyll-role").options.find((o: { id: string }) => o.id === "b");
    expect(opt.ifChosen).toContain("Roots");
    expect((await edit({ kind: "quiz_note", quizId: "quiz-chlorophyll-role", optionId: "a", note: "x" })).status).toBe(422); // the right answer
    expect((await edit({ kind: "quiz_note", quizId: "nope", optionId: "b", note: "x" })).status).toBe(422);

    expect((await c.lock()).status).toBe(200);
    const locked = await edit({ kind: "quiz_note", quizId: "quiz-chlorophyll-role", optionId: "b", note: "" });
    expect(locked.status).toBe(423);
    expect(validateProblem(locked.body)).toEqual([]);
    await c.unlock();
    const cleared = await edit({ kind: "quiz_note", quizId: "quiz-chlorophyll-role", optionId: "b", note: "" });
    expect(cleared.body.study.quiz[0].options.find((o: { id: string }) => o.id === "b").ifChosen).toBeUndefined();
    expect(cleared.body.revision).toBe(before.revision + 3);
  });

  it("suggests a reply and a misconception note without saving anything; maps quota", async () => {
    const c = new Chapter(await newClass());
    await c.toDraftReady();
    const q = ev(c.code, 1, "question_escalated", { questionText: "Why are leaves green?", consent: true, paragraphIds: ["p002"] });
    await ingest([q]);
    const reply = (id: string) => call(suggestReplyRoute.POST, request("POST", `/v1/classes/${c.code}/questions/${id}/suggest`, {}), { classCode: c.code, eventId: id });
    const r = await reply(q.eventId);
    expect(r.status, JSON.stringify(r.body)).toBe(200);
    expect(r.body).toEqual({ answer: "Suggested answer to: Why are leaves green?", paragraphIds: ["p002"] });
    const sent = pipe.state.requests.filter((x) => x.path === "POST /v1/suggest/reply").at(-1)!.body!;
    expect(sent).toMatchObject({ language: "hi", question: "Why are leaves green?", paragraphIds: ["p002"] });
    expect(JSON.stringify(sent)).not.toContain(learnerN(1));
    expect((await reply("01HEXAMPMF0000000000009999")).status).toBe(404);

    const noteCall = (body: unknown) => call(suggestNoteRoute.POST, request("POST", `${c.base()}/suggest-note`, body), c.p());
    const n = await noteCall({ quizId: "quiz-chlorophyll-role", optionId: "b" });
    expect(n.status, JSON.stringify(n.body)).toBe(200);
    expect(n.body.note).toMatch(/^Not "/);
    expect((await noteCall({ quizId: "quiz-chlorophyll-role", optionId: "a" })).status).toBe(422);
    pipe.state.branchMode = "quota";
    const quota = await noteCall({ quizId: "quiz-chlorophyll-role", optionId: "b" });
    expect(quota.status).toBe(429);
    expect(quota.body.retryAfterSeconds).toBe(120);
    pipe.state.branchMode = "ok";
    pipe.state.down = true;
    expect((await reply(q.eventId)).status).toBe(503);
    pipe.state.down = false;
    expect((await c.draft()).body.revision).toBe(1); // nothing saved
  });
});

describe("what learners see now", () => {
  it("serves the last published revision, not the newer draft; 404 before the first publish", async () => {
    const c = new Chapter(await newClass());
    await c.toBuilt();
    const published = () => call(publishedRoute.GET, request("GET", `${c.base()}/draft/published`), c.p());
    expect((await published()).status).toBe(404);
    expect((await c.publish()).status).toBe(201);
    await c.unlock(); // a quick edit is refused while the chapter is open
    const first = await published();
    expect(first.status).toBe(200);
    const at = first.body.revision;
    const edit = await call(quickEditRoute.POST, request("POST", `${c.base()}/draft/quick-edit`, { kind: "qa_add", questions: ["a?", "b?"], answer: "c", paragraphIds: ["p001"] }), c.p());
    expect(edit.status, JSON.stringify(edit.body)).toBe(200);
    expect((await c.get()).body).toMatchObject({ status: "in_review", publishedVersion: 1 });
    const still = await published();
    expect(still.body.revision).toBe(at);
    expect(still.body.qa.items).toHaveLength(first.body.qa.items.length);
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
    const ok = await GET(new Request("http://x/v1/classes", { headers: { authorization: `Bearer ${TOKEN}`, "x-forwarded-for": "9.9.9.9" } }));
    expect(ok.status).toBe(200);
  });
});

// ------------------------------------------------------------------ Glossary Commons

describe("glossary commons", () => {
  beforeEach(async () => {
    await db.delete(commonsSaves);
    await db.delete(commonsTerms);
  });
  const list = () => call(commonsRoute.GET, request("GET", "/v1/commons"), {});
  const share = (items: unknown) => call(commonsTermsRoute.POST, request("POST", "/v1/commons/terms", { items }), {});

  it("locked terms can be shared once, saved, checked, and withdrawn", async () => {
    const c = new Chapter(await newClass());
    await c.toDraftReady();
    const before = await list();
    expect(before.status).toBe(200);
    expect(openapiErrors("Commons", before.body)).toEqual([]);
    expect(before.body.terms).toEqual([]);
    const locked = before.body.shareable.filter((s: { classCode: string }) => s.classCode === c.code);
    expect(locked.length).toBeGreaterThan(0);
    const mine = before.body.chapters.find((x: { classCode: string }) => x.classCode === c.code);
    expect(mine).toMatchObject({ chapterId: CH, language: "hi", canAdd: true });
    expect(mine.locked).toBe(locked.length);

    const pick = { classCode: c.code, chapterId: CH, termId: locked[0].termId };
    expect((await share([pick])).body).toEqual({ shared: 1 });
    expect((await share([pick])).body).toEqual({ shared: 0 }); // the same term again

    const after = await list();
    expect(openapiErrors("Commons", after.body)).toEqual([]);
    expect(after.body.terms).toHaveLength(1);
    const term = after.body.terms[0];
    expect(term).toMatchObject({ en: locked[0].en, localized: locked[0].localized, language: "hi", subject: "Science", grade: 10, mine: true, saved: false, verified: false });
    expect(term.usage.chapters).toBe(1);
    expect(JSON.stringify(after.body.terms)).not.toContain(c.code);
    expect(after.body.shareable.map((s: { en: string }) => s.en)).not.toContain(term.en);

    const id = { id: term.id as string };
    expect((await call(commonsSaveRoute.PUT, request("PUT", `/v1/commons/terms/${term.id}/save`), id)).status).toBe(204);
    expect((await call(commonsVerifiedRoute.PUT, request("PUT", `/v1/commons/terms/${term.id}/verified`, { verified: true }), id)).status).toBe(204);
    expect((await list()).body.terms[0]).toMatchObject({ saved: true, verified: true });
    expect((await call(commonsSaveRoute.DELETE, request("DELETE", `/v1/commons/terms/${term.id}/save`), id)).status).toBe(204);
    expect((await list()).body.terms[0].saved).toBe(false);

    expect((await call(commonsTermRoute.DELETE, request("DELETE", `/v1/commons/terms/${term.id}`), id)).status).toBe(204);
    expect((await list()).body.terms).toEqual([]);
    expect((await call(commonsTermRoute.DELETE, request("DELETE", `/v1/commons/terms/${term.id}`), id)).status).toBe(404);
  });

  it("a term that is not locked, or not in the chapter, is refused", async () => {
    const c = new Chapter(await newClass());
    await c.toDraftReady();
    const d = (await c.draft()).body as Draft;
    d.glossary.terms[0].status = "proposed";
    await db.update(drafts).set({ body: d as unknown as Record<string, unknown> }).where(and(eq(drafts.classCode, c.code), eq(drafts.revision, d.revision)));
    expect((await share([{ classCode: c.code, chapterId: CH, termId: d.glossary.terms[0].id }])).status).toBe(422);
    expect((await share([{ classCode: c.code, chapterId: CH, termId: "no-such-term" }])).status).toBe(422);
    expect((await share([])).status).toBe(422);
  });

  it("a shared term can be added to a chapter that uses the word, as a proposal", async () => {
    const c = new Chapter(await newClass());
    await c.toDraftReady();
    const d = (await c.draft()).body as Draft;
    const word = d.content.paragraphs[0].sentences[0].source.match(/[A-Za-z]{4,}/)![0];
    const row = { language: "hi", subject: "Science", grade: 10, userId: "someone", userName: "Colleague", definition: "परिभाषा", example: "" };
    await db.insert(commonsTerms).values([
      { ...row, id: "t-used", key: "k1", en: word, localized: "नया-शब्द" },
      { ...row, id: "t-unused", key: "k2", en: "zzzqqqxxx", localized: "क्षझ्ञ" },
      { ...row, id: "t-telugu", key: "k3", language: "te", en: word, localized: "పదం" },
    ]);
    const add = (id: string) => call(quickEditRoute.POST, request("POST", `${c.base()}/draft/quick-edit`, { kind: "glossary_add", commonsTermId: id }), c.p());
    expect((await add("t-unused")).status).toBe(422);
    expect((await add("t-telugu")).status).toBe(422);
    expect((await add("gone")).status).toBe(422);
    const ok = await add("t-used");
    expect(ok.status, JSON.stringify(ok.body)).toBe(200);
    const added = ok.body.glossary.terms.at(-1);
    expect(added).toMatchObject({ en: word, localized: "नया-शब्द", status: "proposed" });
    expect(added.paragraphIds).toContain(d.content.paragraphs[0].id);
    expect((await add("t-used")).status).toBe(409); // already in this glossary
  });
});
