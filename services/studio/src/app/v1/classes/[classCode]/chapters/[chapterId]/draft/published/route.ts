import { json, route } from "@/lib/http";
import { etag, publishedDraft } from "@/lib/service/draft";

/** The draft revision that was last published: what learners see now. Any class member. */
export const GET = route<{ classCode: string; chapterId: string }>(async (_req, { params }) => {
  const draft = await publishedDraft(params.classCode, params.chapterId);
  return json(draft, 200, { ETag: etag(draft.revision) });
}, { need: "member" });
