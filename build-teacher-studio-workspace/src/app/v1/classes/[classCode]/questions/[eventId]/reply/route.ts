import { noContent, readJson, route } from "@/lib/http";
import { assertClassCode } from "@/lib/service/classes";
import { replyToQuestion } from "@/lib/service/events";

export const POST = route<{ classCode: string; eventId: string }>(async (req, { params }) => {
  assertClassCode(params.classCode);
  await replyToQuestion(params.classCode, params.eventId, await readJson(req));
  return noContent();
});
