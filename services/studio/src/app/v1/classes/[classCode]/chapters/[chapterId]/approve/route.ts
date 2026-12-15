import { json, route } from "@/lib/http";
import { record } from "@/lib/auth/core";
import { approve, etag } from "@/lib/service/draft";

export const POST = route<{ classCode: string; chapterId: string }>(
  async (_req, { params, actor }) => {
    const draft = await approve(params.classCode, params.chapterId, actor);
    await record(actor, "approved", params, { revision: draft.revision });
    return json(draft, 200, { ETag: etag(draft.revision) });
  },
  { need: "teacher" },
);
