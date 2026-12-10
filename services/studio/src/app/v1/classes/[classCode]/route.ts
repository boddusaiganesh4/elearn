import { json, route } from "@/lib/http";
import { assertClassCode, getClass } from "@/lib/service/classes";

export const GET = route<{ classCode: string }>(async (_req, { params }) => {
  assertClassCode(params.classCode);
  return json(await getClass(params.classCode));
}, { need: "member" });
