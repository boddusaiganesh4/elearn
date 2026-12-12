import { json, route } from "@/lib/http";
import { sourceLayout } from "@/lib/service/sources";

export const GET = route<{ classCode: string; chapterId: string; sourceId: string; page: string }>(
  async (_req, { params }) => json(await sourceLayout(params.classCode, params.chapterId, params.sourceId, params.page), 200, { "Cache-Control": "private, max-age=86400" }),
  { need: "member" },
);
