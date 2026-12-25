import { json, preflight, route } from "@/lib/http";
import { record } from "@/lib/auth/core";
import { approveDraftLesson, etag } from "@/lib/service/draft";

type P = { classCode: string; chapterId: string };

/** Approve the audio lesson; separate from approving the chapter. */
export const POST = route<P>(async (req, { params, actor }) => {
  const saved = await approveDraftLesson(params.classCode, params.chapterId, { ifMatch: req.headers.get("if-match"), holder: req.headers.get("x-lock-holder") }, actor);
  await record(actor, "lesson_approved", { classCode: params.classCode, chapterId: params.chapterId }, { revision: saved.revision });
  return json(saved, 200, { ETag: etag(saved.revision) });
}, { need: "teacher" });
export const OPTIONS = preflight(false);
