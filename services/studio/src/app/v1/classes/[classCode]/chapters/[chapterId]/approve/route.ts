import { json, readJson, route } from "@/lib/http";
import { record } from "@/lib/auth/core";
import { approve, etag } from "@/lib/service/draft";

export const POST = route<{ classCode: string; chapterId: string }>(
  async (req, { params, actor }) => {
    const draft = await approve(params.classCode, params.chapterId, await readJson(req), actor);
    await record(actor, "approved", params, { revision: draft.revision, secondReviewer: draft.review.secondReviewer ?? null });
    return json(draft, 200, { ETag: etag(draft.revision) });
  },
  { need: "teacher" },
);
