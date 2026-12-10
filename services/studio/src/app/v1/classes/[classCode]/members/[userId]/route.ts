import { noContent, route } from "@/lib/http";
import { record } from "@/lib/auth/core";
import { removeMember } from "@/lib/service/accounts";

export const DELETE = route<{ classCode: string; userId: string }>(async (_req, { params, actor }) => {
  const member = await removeMember(params.classCode, params.userId);
  await record(actor, "member_removed", { classCode: params.classCode }, { member: member.name });
  return noContent();
}, { need: "teacher" });
