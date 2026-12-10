import { json, route } from "@/lib/http";
import { record } from "@/lib/auth/core";
import { addSource } from "@/lib/service/chapters";

export const POST = route<{ classCode: string; chapterId: string }>(
  async (req, { params, actor }) => {
    const source = await addSource(params.classCode, params.chapterId, req);
    await record(actor, "source_uploaded", params);
    return json(source, 201);
  },
  { need: "teacher" },
);
