import "dotenv/config";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { sql } from "drizzle-orm";
import { db } from "@/db";
import { audit, chapters, classes, drafts, users } from "@/db/schema";
import * as draftRoute from "@/app/v1/classes/[classCode]/chapters/[chapterId]/draft/route";
import * as lessonRoute from "@/app/v1/classes/[classCode]/chapters/[chapterId]/draft/lesson/route";
import * as approveLessonRoute from "@/app/v1/classes/[classCode]/chapters/[chapterId]/draft/lesson/approve/route";
import * as speechRoute from "@/app/v1/classes/[classCode]/chapters/[chapterId]/draft/lesson/speech/route";
import * as lockRoute from "@/app/v1/classes/[classCode]/chapters/[chapterId]/lock/route";
import * as membersRoute from "@/app/v1/classes/[classCode]/members/route";
import * as memberRoute from "@/app/v1/classes/[classCode]/members/[userId]/route";
import * as meRoute from "@/app/v1/me/route";
import { newId, newSession } from "@/lib/auth/core";
import { applyLessonRules, lessonApproved, lessonReady, nextLineId, openItems, secondsOf } from "@/lib/lesson";
import { sampleTextErrors } from "@/lib/service/draft-rules";
import type { ClassRole, Role } from "@/db/schema";
import type { Draft } from "@/lib/types";
import { ADMIN, ctx, draftWithEnglish, goldenLesson, openapiErrors, read, request, seedAdmin, startPipelineDouble, type PipelineDouble } from "./helpers";

const withLesson = (): Draft => ({ ...draftWithEnglish(true), lesson: goldenLesson() });
const accepted = (d: Draft): Draft => {
  const out = structuredClone(d);
  for (const t of out.lesson!.topics) for (const l of t.lines) if (l.check) l.check.accepted = true;
  return out;
};
const approved = (): Draft => {
  const d = accepted(withLesson());
  Object.assign(d.lesson!, { approvedBy: "Priya Menon", approvedAt: "2026-12-25T10:00:00.000Z" });
  return d;
};
const change = (prev: Draft, fn: (d: Draft) => void, made?: string[]) => {
  const next = structuredClone(prev);
  fn(next);
  return applyLessonRules(prev, next, made);
};

describe("the audio lesson's rules", () => {
  it("can be made only when the English is checked", () => {
    expect(lessonReady(draftWithEnglish())).toBe(false);
    expect(lessonReady(draftWithEnglish(true))).toBe(true);
  });

  it("lists what is still open, and is approved only with nothing open", () => {
    expect(openItems(goldenLesson())).toEqual([{ topicId: "t00", lineId: "t00.l02", kind: "check" }]);
    expect(lessonApproved(approved())).toBe(true);
    const d = approved();
    d.lesson!.topics[1].lines[0].text = " ";
    d.lesson!.topics[1].missing = [{ idea: "Water", line: { speaker: "teacher", kind: "explain", text: "Water.", paragraphIds: ["p002"] } }];
    d.lesson!.topics[2].stale = true;
    d.lesson!.topics[3].lines = [];
    expect(openItems(d.lesson!).map((o) => o.kind)).toEqual(["empty", "missing", "stale", "unwritten"]);
    expect(lessonApproved(d)).toBe(false);
  });

  it("marks only the topics whose chapter text changed, and removes the approval", () => {
    const after = change(approved(), (d) => { d.content.paragraphs[1].sentences[0].source = "Plants need light, water and air."; });
    expect(after.lesson!.topics.filter((t) => t.stale).map((t) => t.id)).toEqual(["t00", "t01"]);
    expect(after.lesson!.approvedBy).toBeUndefined();
  });

  it("does not mind a change of the class-language text", () => {
    const after = change(approved(), (d) => { d.content.paragraphs[1].sentences[0].standard = "बदला हुआ"; });
    expect(after.lesson!.approvedBy).toBe("Priya Menon");
    expect(after.lesson!.topics.some((t) => t.stale)).toBe(false);
  });

  it("notices a changed picture description or spoken equation", () => {
    const spoken = change(approved(), (d) => { d.english!.equations![0].spoken = ["said another way"]; d.lesson!.topics[1].paragraphIds.push("p004"); });
    expect(spoken.lesson!.topics[1].stale).toBe(true);
  });

  it("loses the approval with any change of the lesson, and a save cannot approve", () => {
    expect(change(approved(), (d) => { d.lesson!.topics[1].lines[0].take = 2; }).lesson!.approvedBy).toBeUndefined();
    expect(change(withLesson(), (d) => { d.lesson!.approvedBy = "Someone"; }).lesson!.approvedBy).toBeUndefined();
  });

  it("drops the names of paragraphs that are gone, and a part the AI just wrote is not out of date", () => {
    const gone = change(approved(), (d) => { d.content.paragraphs = d.content.paragraphs.filter((p) => p.id !== "p002"); });
    expect(JSON.stringify(gone.lesson)).not.toContain("p002");
    expect(gone.lesson!.topics[1].stale).toBe(true);
    const made = change(approved(), (d) => { d.content.paragraphs[1].sentences[0].source = "New."; }, ["t01"]);
    expect(made.lesson!.topics[1].stale).toBeUndefined();
  });

  it("gives a new line a free id and tells about how long a part is", () => {
    const t = goldenLesson().topics[1];
    expect(nextLineId(t, "lines")).toBe("t01.l07");
    expect(nextLineId({ ...t, again: [] }, "again")).toBe("t01.a01");
    t.lines = [{ ...t.lines[0], id: "t01.l99" }];
    expect(nextLineId(t, "lines")).toBe("t01.l01");
    expect(secondsOf([{ ...t.lines[0], text: "x".repeat(28), pauseAfterMs: 4000 }])).toBe(6);
  });

  it("keeps sample text of the test AI away from students once approved", () => {
    const d = approved();
    d.lesson!.topics[0].lines[0].text = "[en] Topic";
    expect(sampleTextErrors(d).map((e) => e.path)).toEqual(["/lesson/t00.l01"]);
  });
});

// ------------------------------------------------------------------ the API

const [CODE, CH] = ["LESSN1", "how-plants-make-food"];
const base = `/v1/classes/${CODE}/chapters/${CH}/draft`;
const p = { classCode: CODE, chapterId: CH };
let pipe: PipelineDouble;
let revision = 1;

const call = async (handler: (r: Request, c: never) => Promise<Response>, req: Request, params: Record<string, string>) => read(await handler(req, ctx(params) as never));
const editing = () => ({ "If-Match": `"${revision}"`, "X-Lock-Holder": "tab-1" });
const step = async (body: unknown) => {
  const r = await call(lessonRoute.POST, request("POST", `${base}/lesson`, body, editing()), p);
  if (r.status === 200) revision = r.body.revision;
  return r;
};
const approve = () => call(approveLessonRoute.POST, request("POST", `${base}/lesson/approve`, undefined, editing()), p);
const save = async (d: Draft) => {
  const r = await call(draftRoute.PUT, request("PUT", base, d, editing()), p);
  if (r.status === 200) revision = r.body.revision;
  return r;
};

beforeAll(async () => {
  pipe = await startPipelineDouble();
  process.env.PIPELINE_URL = pipe.url;
});
afterAll(() => pipe.close());
beforeEach(async () => {
  await db.execute(sql`TRUNCATE studio_users, studio_sessions, studio_class_members, studio_audit, studio_locks, studio_drafts, studio_chapters, studio_classes CASCADE`);
  await seedAdmin();
  pipe.state.branchMode = "ok";
  revision = 1;
  await db.insert(classes).values({ classCode: CODE, name: "Class 6 Science", subject: "Science", grade: 6, language: "hi" });
  await db.insert(chapters).values({ classCode: CODE, chapterId: CH, title: "How plants make food", status: "in_review", draftRevision: 1, license: { name: "x", redistributable: true } });
  await db.insert(drafts).values({ classCode: CODE, chapterId: CH, revision: 1, body: draftWithEnglish(true) as unknown as Record<string, unknown> });
  expect((await call(lockRoute.POST, request("POST", `/v1/classes/${CODE}/chapters/${CH}/lock`, { holder: "tab-1" }), p)).status).toBe(200);
});

describe("making and approving a lesson", () => {
  it("plans it, writes it part by part, and approves it once the marked lines are accepted", async () => {
    const plan = await step({ step: "plan" });
    expect(plan.status).toBe(200);
    expect(plan.body.lesson.topics.every((t: { lines: unknown[] }) => !t.lines.length)).toBe(true);
    expect((await approve()).body.errors.map((e: { message: string }) => e.message)).toContain("is not written yet");
    for (const t of plan.body.lesson.topics) expect((await step({ step: "write", topicId: t.id })).status).toBe(200);
    const now = await call(draftRoute.GET, request("GET", base), p);
    expect(now.body.lesson.topics[1].lines).toHaveLength(6);

    const refused = await approve();
    expect(refused.status).toBe(422);
    expect(refused.body.errors).toEqual([{ path: "/lesson/t00.l02", message: "is marked for you to check" }]);
    expect((await save(accepted(now.body))).status).toBe(200);
    const done = await approve();
    expect(done.status).toBe(200);
    expect(done.body.lesson.approvedBy).toBe(ADMIN.name);
    revision = done.body.revision;
    expect((await db.select().from(audit)).map((a) => a.action)).toContain("lesson_approved");

    // Changing one line takes the approval away.
    const edit = structuredClone(done.body) as Draft;
    edit.lesson!.topics[1].lines[4].text = "Soil is not the food.";
    expect((await save(edit)).body.lesson.approvedBy).toBeUndefined();
  });

  it("needs checked English, a known part, the lock and the newest revision", async () => {
    expect((await step({ step: "write", topicId: "t01" })).status).toBe(422);
    expect((await step({ step: "sing" })).status).toBe(422);
    const stale = await call(lessonRoute.POST, request("POST", `${base}/lesson`, { step: "plan" }, { ...editing(), "If-Match": '"9"' }), p);
    expect(stale.status).toBe(409);
    expect((await call(lessonRoute.POST, request("POST", `${base}/lesson`, { step: "plan" }, { ...editing(), "X-Lock-Holder": "other" }), p)).status).toBe(423);
    pipe.state.branchMode = "quota";
    expect((await step({ step: "plan" })).status).toBe(429);
    const unchecked = await save({ ...draftWithEnglish(false), revision: 1 });
    expect(unchecked.status).toBe(200);
    expect((await step({ step: "plan" })).body.detail).toContain("Check the English first");
  });

  it("refuses a lesson with a repeated line or an unknown paragraph", async () => {
    const d = { ...draftWithEnglish(true), lesson: goldenLesson() };
    d.lesson.topics[1].lines[1].id = "t01.l01";
    d.lesson.topics[1].lines[2].paragraphIds = ["p999"];
    d.lesson.topics[2].lines[0].id = "t01.l09";
    const r = await save(d);
    expect(r.status).toBe(422);
    expect(r.body.errors.map((e: { path: string }) => e.path)).toEqual(expect.arrayContaining(["/lesson/topics/1/lines/1/id", "/lesson/topics/1/lines/2/paragraphIds", "/lesson/topics/2/lines/0/id"]));
  });

  it("speaks one line for the teacher", async () => {
    const say = (body: unknown) => speechRoute.POST(request("POST", `${base}/lesson/speech`, body), ctx(p) as never);
    const heard = await say({ text: "Think of a kitchen.", speaker: "student", take: 2 });
    expect([heard.status, heard.headers.get("content-type"), await heard.text()]).toEqual([200, "audio/ogg", "OggS student 2 Think of a kitchen."]);
    expect((await say({ text: " ", speaker: "narrator", take: 0 })).status).toBe(422);
  });
});

describe("what a student's app opens on", () => {
  async function person(name: string, role: Role, classRole: ClassRole) {
    const id = newId();
    await db.insert(users).values({ id, name, email: `${name.toLowerCase()}@school.example`, role });
    await db.execute(sql`INSERT INTO studio_class_members (class_code, user_id, role) VALUES (${CODE}, ${id}, ${classRole})`);
    const { token } = await newSession(id, "app");
    return { id, get: (url: string) => request("GET", url, undefined, { Authorization: `Bearer ${token}` }), send: (m: string, url: string, body: unknown) => request(m, url, body, { Authorization: `Bearer ${token}` }) };
  }
  const list = `/v1/classes/${CODE}/members`;

  it("is set by a teacher, seen by the student and the teachers, and by nobody else", async () => {
    const [priya, rao, kabir] = [await person("Priya", "teacher", "teacher"), await person("Rao", "teacher", "reviewer"), await person("Kabir", "student", "student")];
    const one = { classCode: CODE, userId: kabir.id };
    const set = (who: typeof priya, home: unknown) => call(memberRoute.PATCH, who.send("PATCH", `${list}/${kabir.id}`, { home }), one);
    expect((await call(meRoute.GET, kabir.get("/v1/me"), {})).body.home).toBe("standard");
    expect((await set(rao, "voice")).status).toBe(403);
    expect((await set(kabir, "voice")).status).toBeGreaterThanOrEqual(400);
    expect((await set(priya, "loud")).status).toBe(422);
    const saved = await set(priya, "voice");
    expect(saved.body.home).toBe("voice");
    expect(openapiErrors("Member", saved.body)).toEqual([]);
    expect((await call(memberRoute.PATCH, priya.send("PATCH", `${list}/${rao.id}`, { home: "voice" }), { classCode: CODE, userId: rao.id })).status).toBe(404);

    const me = (await call(meRoute.GET, kabir.get("/v1/me"), {})).body;
    expect(me.home).toBe("voice");
    expect(openapiErrors("Me", me)).toEqual([]);
    expect((await call(meRoute.GET, priya.get("/v1/me"), {})).body.home).toBeUndefined();
    const homes = async (who: typeof priya) => (await call(membersRoute.GET, who.get(list), { classCode: CODE })).body.map((m: { home?: string }) => m.home).filter(Boolean);
    expect(await homes(priya)).toEqual(["voice"]);
    expect(await homes(rao)).toEqual([]);
    const csv = await (await membersRoute.GET(priya.get(`${list}?format=csv`), ctx({ classCode: CODE }) as never)).text();
    expect(csv).not.toContain("voice");
    expect(JSON.stringify(await db.select().from(audit))).not.toContain("voice");
  });

  it("can be chosen when the student is added, and only for students", async () => {
    const priya = await person("Priya", "teacher", "teacher");
    const add = (body: unknown) => call(membersRoute.POST, priya.send("POST", list, body), { classCode: CODE });
    const farah = await add({ email: "farah@school.example", name: "Farah Ali", role: "student", home: "voice" });
    expect([farah.status, farah.body.member.home]).toEqual([201, "voice"]);
    // Adding the same student to another subject without a choice keeps it.
    expect((await add({ email: "farah@school.example", role: "student" })).body.member.home).toBe("voice");
    expect((await add({ email: "farah@school.example", role: "teacher", home: "voice" })).status).toBe(422);
  });
});
