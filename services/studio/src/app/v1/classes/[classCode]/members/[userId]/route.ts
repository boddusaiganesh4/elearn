import { json, noContent, readJson, route } from "@/lib/http";
import { record } from "@/lib/auth/core";
import { removeMember, updateMember } from "@/lib/service/accounts";

/** What a student's app opens on. The activity log says only that a setting changed, not which one. */
export const PATCH = route<{ classCode: string; userId: string }>(async (req, { params, actor }) => {
  const member = await updateMember(params.classCode, params.userId, await readJson(req));
  await record(actor, "member_updated", { classCode: params.classCode }, { member: member.name });
  return json(member);
}, { need: "teacher" });

export const DELETE = route<{ classCode: string; userId: string }>(async (_req, { params, actor }) => {
  const member = await removeMember(params.classCode, params.userId);
  await record(actor, "member_removed", { classCode: params.classCode }, { member: member.name });
  return noContent();
}, { need: "teacher" });
