import { json, readJson, preflight, route } from "@/lib/http";
import { record } from "@/lib/auth/core";
import { etag, rewriteDraftPage } from "@/lib/service/draft";

type P = { classCode: string; chapterId: string; page: string };

/** Make one page of the book again as Explain, Short or Skip. */
export const POST = route<P>(async (req, { params, actor }) => {
  const saved = await rewriteDraftPage(params.classCode, params.chapterId, Number(params.page), { ifMatch: req.headers.get("if-match"), holder: req.headers.get("x-lock-holder") }, await readJson(req));
  await record(actor, "draft_saved", { classCode: params.classCode, chapterId: params.chapterId }, { revision: saved.revision, page: Number(params.page) });
  return json(saved, 200, { ETag: etag(saved.revision) });
}, { need: "teacher" });
export const OPTIONS = preflight(false);
