import { json, preflight, readJson, route } from "@/lib/http";
import { record } from "@/lib/auth/core";
import { assertClassCode, getClassRow } from "@/lib/service/classes";
import { createTextbook, listTextbooks } from "@/lib/service/textbooks";

export const GET = route<{ classCode: string }>(async (_req, { params }) => {
  assertClassCode(params.classCode);
  await getClassRow(params.classCode);
  return json(await listTextbooks(params.classCode));
}, { need: "member" });
export const POST = route<{ classCode: string }>(async (req, { params, actor }) => {
  assertClassCode(params.classCode);
  const book = await createTextbook(params.classCode, await readJson(req));
  await record(actor, "textbook_saved", { classCode: params.classCode }, { title: book.title });
  return json(book, 201);
}, { need: "teacher" });
export const OPTIONS = preflight(false);
