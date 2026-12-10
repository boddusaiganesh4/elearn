import { json, readJson, preflight, route } from "@/lib/http";
import { record } from "@/lib/auth/core";
import { assertClassCode } from "@/lib/service/classes";
import { createChapter, listChapters } from "@/lib/service/chapters";

export const GET = route<{ classCode: string }>(async (_req, { params }) => {
  assertClassCode(params.classCode);
  return json(await listChapters(params.classCode));
}, { need: "member" });
export const POST = route<{ classCode: string }>(async (req, { params, actor }) => {
  assertClassCode(params.classCode);
  const chapter = await createChapter(params.classCode, await readJson(req));
  await record(actor, "chapter_created", { classCode: params.classCode, chapterId: chapter.chapterId });
  return json(chapter, 201);
}, { need: "teacher" });
export const OPTIONS = preflight(false);
