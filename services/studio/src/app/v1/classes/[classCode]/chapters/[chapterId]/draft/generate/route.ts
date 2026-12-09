import { json, route } from "@/lib/http";
import { generateDraft } from "@/lib/service/flow";

export const POST = route<{ classCode: string; chapterId: string }>(async (req, { params }) => {
  const body = await req.json().catch(() => ({}));
  return json(await generateDraft(params.classCode, params.chapterId, body), 202);
});
