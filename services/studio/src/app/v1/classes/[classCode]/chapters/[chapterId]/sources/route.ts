import { json, route } from "@/lib/http";
import { record } from "@/lib/auth/core";
import { addSource } from "@/lib/service/chapters";
import { listSources } from "@/lib/service/sources";

export const GET = route<{ classCode: string; chapterId: string }>(
  async (_req, { params }) => json(await listSources(params.classCode, params.chapterId)),
  { need: "member" },
);

export const POST = route<{ classCode: string; chapterId: string }>(
  async (req, { params, actor }) => {
    const source = await addSource(params.classCode, params.chapterId, req);
    await record(actor, "source_uploaded", params);
    return json(source, 201);
  },
  { need: "teacher" },
);
