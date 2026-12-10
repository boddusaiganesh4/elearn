import { noContent, readJson, route } from "@/lib/http";
import { record } from "@/lib/auth/core";
import { assertClassCode } from "@/lib/service/classes";
import { replyToQuestion } from "@/lib/service/events";

export const POST = route<{ classCode: string; eventId: string }>(async (req, { params, actor }) => {
  assertClassCode(params.classCode);
  await replyToQuestion(params.classCode, params.eventId, await readJson(req));
  await record(actor, "reply_sent", { classCode: params.classCode }); // no question text or learner id in the log
  return noContent();
}, { need: "teacher" });
