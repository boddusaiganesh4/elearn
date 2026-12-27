import { json, preflight, route } from "@/lib/http";
import { record } from "@/lib/auth/core";
import { approveDraftTranslation, etag } from "@/lib/service/draft";

type P = { classCode: string; chapterId: string; language: string };

/** The teacher has read this language: students may get it. */
export const POST = route<P>(async (req, { params, actor }) => {
  const saved = await approveDraftTranslation(params.classCode, params.chapterId, params.language, { ifMatch: req.headers.get("if-match"), holder: req.headers.get("x-lock-holder") }, actor);
  await record(actor, "draft_saved", { classCode: params.classCode, chapterId: params.chapterId }, { revision: saved.revision });
  return json(saved, 200, { ETag: etag(saved.revision) });
}, { need: "teacher" });
export const OPTIONS = preflight(false);
