import { json, preflight, route } from "@/lib/http";
import { record } from "@/lib/auth/core";
import { etag, makeDraftTranslation, removeDraftTranslation } from "@/lib/service/draft";

type P = { classCode: string; chapterId: string; language: string };
const editing = (req: Request) => ({ ifMatch: req.headers.get("if-match"), holder: req.headers.get("x-lock-holder") });

/** Make this language, or write the lines that are missing or out of date, for the teacher to check. */
export const POST = route<P>(async (req, { params, actor }) => {
  const saved = await makeDraftTranslation(params.classCode, params.chapterId, params.language, editing(req));
  await record(actor, "draft_saved", { classCode: params.classCode, chapterId: params.chapterId }, { revision: saved.revision });
  return json(saved, 200, { ETag: etag(saved.revision) });
}, { need: "teacher" });

/** Take this language off the chapter. */
export const DELETE = route<P>(async (req, { params, actor }) => {
  const saved = await removeDraftTranslation(params.classCode, params.chapterId, params.language, editing(req));
  await record(actor, "draft_saved", { classCode: params.classCode, chapterId: params.chapterId }, { revision: saved.revision });
  return json(saved, 200, { ETag: etag(saved.revision) });
}, { need: "teacher" });
export const OPTIONS = preflight(false);
