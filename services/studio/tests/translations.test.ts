import "dotenv/config";
import { createHash } from "node:crypto";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { sql } from "drizzle-orm";
import { db } from "@/db";
import { chapters, classes, drafts } from "@/db/schema";
import * as draftRoute from "@/app/v1/classes/[classCode]/chapters/[chapterId]/draft/route";
import * as generateRoute from "@/app/v1/classes/[classCode]/chapters/[chapterId]/draft/generate/route";
import * as languageRoute from "@/app/v1/classes/[classCode]/chapters/[chapterId]/draft/translations/[language]/route";
import * as approveRoute from "@/app/v1/classes/[classCode]/chapters/[chapterId]/draft/translations/[language]/approve/route";
import * as speechRoute from "@/app/v1/classes/[classCode]/chapters/[chapterId]/draft/lesson/speech/route";
import * as lockRoute from "@/app/v1/classes/[classCode]/chapters/[chapterId]/lock/route";
import { applyTranslationRules, inLanguage, madeFrom, sourceLines, translationState } from "@/lib/translations";
import type { Draft } from "@/lib/types";
import { applyEnglishRules } from "@/lib/english";
import { ADMIN, ctx, draftWithEnglish, goldenLesson, read, request, seedAdmin, startPipelineDouble, type PipelineDouble } from "./helpers";

/** Every line of one language, as the AI would have written it. */
function filled(d: Draft, code: string): Draft {
  const source = sourceLines(d, code);
  const strings = Object.fromEntries([...source.keys()].map((path) => [path, `${code} ${path}`]));
  const from = Object.fromEntries([...source].map(([path, english]) => [path, madeFrom(english)]));
  return { ...d, translations: { ...d.translations, [code]: { strings, from } } };
}
const change = (prev: Draft, fn: (d: Draft) => void, how?: { approved?: string }) => {
  const next = structuredClone(prev);
  fn(next);
  return applyTranslationRules(prev, next, how);
};
const approvedTe = () => change(filled(draftWithEnglish(true), "te"), (d) => { Object.assign(d.translations!.te, { checked: true, checkedBy: "Priya Menon", checkedAt: "2026-12-27T10:00:00.000Z" }); }, { approved: "te" });

describe("the rules of more languages", () => {
  it("remembers a line's English the way the pipeline does", () => {
    for (const text of ["", "magnet", "x".repeat(55), "x".repeat(64), "అయస్కాంతం ఇనుమును లాగుతుంది. ".repeat(20)]) {
      expect(madeFrom(text)).toBe(createHash("sha1").update(text, "utf-8").digest("hex").slice(0, 12));
    }
  });

  it("asks the whole chapter of an added language and only the voice lesson of the class language", () => {
    const d = { ...draftWithEnglish(true), lesson: goldenLesson() };
    expect(new Set([...sourceLines(d, "te").keys()].map((p) => p.split("/")[0]))).toContain("quiz");
    expect(new Set([...sourceLines(d, "hi").keys()].map((p) => p.split("/")[0]))).toEqual(new Set(["speakers", "topics", "lesson"]));
  });

  it("is approved until a line or its English changes", () => {
    const d = approvedTe();
    expect(translationState(d, "te").checked).toBe(true);
    expect(change(d, (x) => { x.study.flashcards[0].paragraphIds = ["p003"]; }).translations!.te.checked).toBe(true);

    const typed = change(d, (x) => { x.translations!.te.strings["summary/text"] = "నా మాటలు"; });
    expect(typed.translations!.te.checked).toBeUndefined();
    expect(translationState(typed, "te").stale.size).toBe(0);

    const english = change(d, (x) => { x.english!.summary!.text += " More."; });
    expect([...translationState(english, "te").stale]).toEqual(["summary/text"]);
    expect(english.translations!.te.checked).toBeUndefined();
  });

  it("cannot be approved by a save", () => {
    const d = filled(draftWithEnglish(true), "te");
    expect(change(d, (x) => { x.translations!.te.checked = true; }).translations!.te.checked).toBeUndefined();
  });

  it("drops the lines of an item that is gone, and shows the chapter in that language", () => {
    const d = approvedTe();
    const fewer = structuredClone(d);
    fewer.study.flashcards = fewer.study.flashcards.slice(1);
    const removed = applyTranslationRules(d, applyEnglishRules(d, fewer)); // the order the website applies them in
    expect(Object.keys(removed.translations!.te.strings).filter((p) => p.startsWith(`flashcards/${d.study.flashcards[0].id}/`))).toEqual([]);

    const shown = inLanguage(d, "te");
    const quiz = d.study.quiz[0];
    expect(shown.content.targetLanguage).toBe("te");
    expect(shown.study.quiz[0].options[0].text).toBe(`te quiz/${quiz.id}/options/${quiz.options[0].id}/text`);
    expect(shown.study.quiz[0].correctOptionId).toBe(quiz.correctOptionId);
    expect(shown.glossary.terms[0].localized).toBe(`te glossary/${d.glossary.terms[0].id}/localized`);
    expect(d.content.targetLanguage).toBe("hi"); // the draft itself is not touched
  });
});

// ------------------------------------------------------------------ the API

const [CODE, CH] = ["LANGS1", "how-plants-make-food"];
const base = `/v1/classes/${CODE}/chapters/${CH}/draft`;
const p = { classCode: CODE, chapterId: CH };
let pipe: PipelineDouble;
let revision = 1;

const call = async (handler: (r: Request, c: never) => Promise<Response>, req: Request, params: Record<string, string>) => read(await handler(req, ctx(params) as never));
const editing = () => ({ "If-Match": `"${revision}"`, "X-Lock-Holder": "tab-1" });
const kept = async <R extends { status: number; body: { revision: number } }>(r: R) => {
  if (r.status === 200) revision = r.body.revision;
  return r;
};
const make = async (code: string) => kept(await call(languageRoute.POST, request("POST", `${base}/translations/${code}`, undefined, editing()), { ...p, language: code }));
const remove = async (code: string) => kept(await call(languageRoute.DELETE, request("DELETE", `${base}/translations/${code}`, undefined, editing()), { ...p, language: code }));
const approve = async (code: string) =>
  kept(await call(approveRoute.POST, request("POST", `${base}/translations/${code}/approve`, undefined, editing()), { ...p, language: code }));
const save = async (d: Draft) => kept(await call(draftRoute.PUT, request("PUT", base, d, editing()), p));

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

describe("adding, correcting and approving a language", () => {
  it("adds it, lets the teacher correct a line, and approves it by name", async () => {
    const added = await make("te");
    expect(added.status).toBe(200);
    expect(added.body.translations.te.strings["summary/text"]).toBe("te summary/text");
    expect(Object.keys(added.body.translations.te.flags)).toHaveLength(1);
    expect(added.body.translations.te.checked).toBeUndefined();

    const done = await approve("te");
    expect(done.status).toBe(200);
    expect(done.body.translations.te.checkedBy).toBe(ADMIN.name);
    expect(done.body.translations.te.flags).toBeUndefined();

    const edit = structuredClone(done.body) as Draft;
    edit.translations!.te.strings["summary/text"] = "నా మాటలు";
    expect((await save(edit)).body.translations.te.checked).toBeUndefined();

    expect((await remove("te")).body.translations).toBeUndefined();
    expect((await remove("te")).status).toBe(404);
  });

  it("will not approve a language with lines still to make, and offers only the app's languages", async () => {
    expect((await make("ta")).status).toBe(404);
    expect((await approve("te")).status).toBe(404);
    const added = await make("te");
    const holed = structuredClone(added.body) as Draft;
    delete holed.translations!.te.strings["summary/text"];
    expect((await save(holed)).status).toBe(200);
    const refused = await approve("te");
    expect(refused.status).toBe(422);
    expect(refused.body.errors[0].path).toBe("/translations/te/summary/text");
    pipe.state.branchMode = "quota";
    expect((await make("te")).status).toBe(429);
    pipe.state.branchMode = "ok";
    expect((await make("te")).status).toBe(200);
    expect((await approve("te")).status).toBe(200);
  });

  it("asks the pipeline for the ticked languages when a draft is made", async () => {
    await db.update(chapters).set({ status: "sources_added", sourceIds: ["src-1"], draftRevision: 0 });
    const generate = (languages: unknown) => call(generateRoute.POST, request("POST", `${base}/generate`, { languages }), p);
    expect((await generate(["ta"])).status).toBe(422);
    expect((await generate(["te", "hi", "kn"])).status).toBe(202);
    expect(pipe.state.requests.findLast((r) => r.path === "POST /v1/jobs")!.body!.languages).toEqual(["te", "kn"]);
  });

  it("speaks a line in the language asked for", async () => {
    const say = (body: unknown) => speechRoute.POST(request("POST", `${base}/lesson/speech`, body), ctx(p) as never);
    expect(await (await say({ text: "నమస్తే", speaker: "teacher", language: "te" })).text()).toBe("OggS teacher 1 నమస్తే te");
    expect((await say({ text: "Hello", speaker: "teacher", language: "fr" })).status).toBe(422);
  });
});
