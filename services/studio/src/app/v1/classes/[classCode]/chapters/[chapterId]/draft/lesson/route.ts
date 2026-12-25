import { json, preflight, readJson, route } from "@/lib/http";
import { record } from "@/lib/auth/core";
import { etag, writeDraftLesson } from "@/lib/service/draft";

type P = { classCode: string; chapterId: string };

/** Plan a new audio lesson, or write one part of it, for the teacher to check. */
export const POST = route<P>(async (req, { params, actor }) => {
  const saved = await writeDraftLesson(params.classCode, params.chapterId, { ifMatch: req.headers.get("if-match"), holder: req.headers.get("x-lock-holder") }, await readJson(req));
  await record(actor, "draft_saved", { classCode: params.classCode, chapterId: params.chapterId }, { revision: saved.revision });
  return json(saved, 200, { ETag: etag(saved.revision) });
}, { need: "teacher" });
export const OPTIONS = preflight(false);
