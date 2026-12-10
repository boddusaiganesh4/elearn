import { json, route } from "@/lib/http";
import { record } from "@/lib/auth/core";
import { publish } from "@/lib/service/publish";

export const POST = route<{ classCode: string; chapterId: string }>(
  async (req, { params, actor }) => {
    const body = await req.json().catch(() => ({}));
    const result = await publish(params.classCode, params.chapterId, body);
    await record(actor, "published", params, { version: (result as { version?: number }).version });
    return json(result, 201);
  },
  { need: "teacher" },
);
