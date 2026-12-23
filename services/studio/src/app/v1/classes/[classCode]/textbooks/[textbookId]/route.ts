import { json, noContent, preflight, readJson, route } from "@/lib/http";
import { record } from "@/lib/auth/core";
import { assertClassCode } from "@/lib/service/classes";
import { deleteTextbook, updateTextbook } from "@/lib/service/textbooks";

type P = { classCode: string; textbookId: string };

export const PUT = route<P>(async (req, { params, actor }) => {
  assertClassCode(params.classCode);
  const book = await updateTextbook(params.classCode, params.textbookId, await readJson(req));
  await record(actor, "textbook_saved", { classCode: params.classCode }, { title: book.title });
  return json(book);
}, { need: "teacher" });
export const DELETE = route<P>(async (_req, { params, actor }) => {
  assertClassCode(params.classCode);
  const { title } = await deleteTextbook(params.classCode, params.textbookId);
  await record(actor, "textbook_deleted", { classCode: params.classCode }, { title });
  return noContent();
}, { need: "teacher" });
export const OPTIONS = preflight(false);
