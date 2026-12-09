import { json, route } from "@/lib/http";
import { addSource } from "@/lib/service/chapters";

export const POST = route<{ classCode: string; chapterId: string }>(async (req, { params }) =>
  json(await addSource(params.classCode, params.chapterId, req), 201),
);
