import { json, readJson, route } from "@/lib/http";
import { record } from "@/lib/auth/core";
import { addMember, listMembers } from "@/lib/service/accounts";

export const GET = route<{ classCode: string }>(async (_req, { params }) => json(await listMembers(params.classCode)), { need: "member" });

/** Adds a person by email. A new student account may be made here; its temporary password is returned once. */
export const POST = route<{ classCode: string }>(async (req, { params, actor }) => {
  const added = await addMember(actor, params.classCode, await readJson(req));
  await record(actor, "member_added", { classCode: params.classCode }, { member: added.member.email, role: added.member.role });
  return json(added, 201);
}, { need: "teacher" });
