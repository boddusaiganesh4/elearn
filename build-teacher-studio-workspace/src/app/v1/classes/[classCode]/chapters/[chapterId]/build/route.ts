import { json, route } from "@/lib/http";
import { buildPack } from "@/lib/service/flow";

export const POST = route<{ classCode: string; chapterId: string }>(async (_req, { params }) =>
  json(await buildPack(params.classCode, params.chapterId), 202),
);
