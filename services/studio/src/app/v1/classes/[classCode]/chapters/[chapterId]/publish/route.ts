import { json, route } from "@/lib/http";
import { publish } from "@/lib/service/publish";

export const POST = route<{ classCode: string; chapterId: string }>(async (req, { params }) => {
  const body = await req.json().catch(() => ({}));
  return json(await publish(params.classCode, params.chapterId, body), 201);
});
