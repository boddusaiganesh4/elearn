import { json, readJson, preflight, route } from "@/lib/http";
import { record } from "@/lib/auth/core";
import { etag, readDraft, saveDraft } from "@/lib/service/draft";

type P = { classCode: string; chapterId: string };

export const GET = route<P>(async (_req, { params }) => {
  const draft = await readDraft(params.classCode, params.chapterId);
  return json(draft, 200, { ETag: etag(draft.revision) });
}, { need: "member" });
export const PUT = route<P>(async (req, { params, actor }) => {
  const body = await readJson(req);
  const saved = await saveDraft(params.classCode, params.chapterId, { ifMatch: req.headers.get("if-match"), holder: req.headers.get("x-lock-holder") }, body);
  await record(actor, "draft_saved", params, { revision: saved.revision });
  return json(saved, 200, { ETag: etag(saved.revision) });
}, { need: "teacher" });
export const OPTIONS = preflight(false);
