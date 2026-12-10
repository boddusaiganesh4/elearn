import { json, route } from "@/lib/http";
import { record } from "@/lib/auth/core";
import { etag, secondReview } from "@/lib/service/draft";

/** A different signed-in member signs off an approved draft (plan 5.5: a real cross-account check). */
export const POST = route<{ classCode: string; chapterId: string }>(
  async (_req, { params, actor }) => {
    const draft = await secondReview(params.classCode, params.chapterId, actor);
    await record(actor, "second_review", params, { revision: draft.revision });
    return json(draft, 200, { ETag: etag(draft.revision) });
  },
  { need: "member" },
);
