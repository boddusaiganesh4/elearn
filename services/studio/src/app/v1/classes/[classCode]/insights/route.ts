import { json, route } from "@/lib/http";
import { assertClassCode } from "@/lib/service/classes";
import { insights, parseDays } from "@/lib/service/events";

export const GET = route<{ classCode: string }>(async (req, { params }) => {
  assertClassCode(params.classCode);
  return json(await insights(params.classCode, parseDays(new URL(req.url).searchParams.get("days"))));
}, { need: "member" });
