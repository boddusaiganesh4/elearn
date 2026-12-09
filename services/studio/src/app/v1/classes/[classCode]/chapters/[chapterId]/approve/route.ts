import { json, readJson, route } from "@/lib/http";
import { approve, etag } from "@/lib/service/draft";

export const POST = route<{ classCode: string; chapterId: string }>(async (req, { params }) => {
  const draft = await approve(params.classCode, params.chapterId, await readJson(req));
  return json(draft, 200, { ETag: etag(draft.revision) });
});
