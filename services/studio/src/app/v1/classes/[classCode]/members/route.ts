import { json, readJson, route } from "@/lib/http";
import { record } from "@/lib/auth/core";
import { addMember, listMembers } from "@/lib/service/accounts";

export const GET = route<{ classCode: string }>(async (_req, { params }) => json(await listMembers(params.classCode)), { need: "member" });
export const POST = route<{ classCode: string }>(async (req, { params, actor }) => {
  const member = await addMember(params.classCode, await readJson(req));
  await record(actor, "member_added", { classCode: params.classCode }, { member: member.name, role: member.role });
  return json(member, 201);
}, { need: "teacher" });
