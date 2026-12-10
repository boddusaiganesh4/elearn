import { json, readJson, route } from "@/lib/http";
import { record } from "@/lib/auth/core";
import { etag, quickEdit } from "@/lib/service/draft";

/** Add a Q&A item or a misconception note from Insights. A new revision, refused (423) while the chapter is open in the editor. */
export const POST = route<{ classCode: string; chapterId: string }>(async (req, { params, actor }) => {
  const body = await readJson(req);
  const saved = await quickEdit(params.classCode, params.chapterId, body);
  await record(actor, "draft_saved", params, { revision: saved.revision, from: "insights", kind: (body as { kind?: string }).kind });
  return json(saved, 200, { ETag: etag(saved.revision) });
}, { need: "teacher" });
