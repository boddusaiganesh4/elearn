import { json, route } from "@/lib/http";
import { record } from "@/lib/auth/core";
import { buildPack } from "@/lib/service/flow";

export const POST = route<{ classCode: string; chapterId: string }>(
  async (_req, { params, actor }) => {
    const job = await buildPack(params.classCode, params.chapterId);
    await record(actor, "build_started", params);
    return json(job, 202);
  },
  { need: "teacher" },
);
