import { json, readJson, preflight, route } from "@/lib/http";
import { assertClassCode } from "@/lib/service/classes";
import { createChapter, listChapters } from "@/lib/service/chapters";

export const GET = route<{ classCode: string }>(async (_req, { params }) => {
  assertClassCode(params.classCode);
  return json(await listChapters(params.classCode));
});
export const POST = route<{ classCode: string }>(async (req, { params }) => {
  assertClassCode(params.classCode);
  return json(await createChapter(params.classCode, await readJson(req)), 201);
});
export const OPTIONS = preflight(false);
