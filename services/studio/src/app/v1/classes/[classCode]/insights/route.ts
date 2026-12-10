import { json, route } from "@/lib/http";
import { assertClassCode } from "@/lib/service/classes";
import { insights } from "@/lib/service/events";

export const GET = route<{ classCode: string }>(async (_req, { params }) => {
  assertClassCode(params.classCode);
  return json(await insights(params.classCode));
}, { need: "member" });
