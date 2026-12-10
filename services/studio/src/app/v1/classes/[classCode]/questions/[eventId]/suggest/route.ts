import { json, route } from "@/lib/http";
import { assertClassCode } from "@/lib/service/classes";
import { suggestReplyFor } from "@/lib/service/suggest";

/** An AI-drafted reply to an escalated question, from the chapter only. Spends quota, so teachers only; nothing is sent. */
export const POST = route<{ classCode: string; eventId: string }>(async (_req, { params }) => {
  assertClassCode(params.classCode);
  return json(await suggestReplyFor(params.classCode, params.eventId));
}, { need: "teacher" });
