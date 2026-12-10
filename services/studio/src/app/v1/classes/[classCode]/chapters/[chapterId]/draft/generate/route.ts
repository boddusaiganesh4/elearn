import { json, route } from "@/lib/http";
import { record } from "@/lib/auth/core";
import { generateDraft } from "@/lib/service/flow";

export const POST = route<{ classCode: string; chapterId: string }>(
  async (req, { params, actor }) => {
    const body = await req.json().catch(() => ({}));
    const job = await generateDraft(params.classCode, params.chapterId, body);
    await record(actor, "draft_generated", params);
    return json(job, 202);
  },
  { need: "teacher" },
);
