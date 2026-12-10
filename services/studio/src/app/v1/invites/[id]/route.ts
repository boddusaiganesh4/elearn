import { noContent, route } from "@/lib/http";
import { record } from "@/lib/auth/core";
import { revokeInvite } from "@/lib/service/accounts";

export const DELETE = route<{ id: string }>(async (_req, { params, actor }) => {
  const invite = await revokeInvite(actor, params.id);
  await record(actor, "invite_revoked", invite.classCode ? { classCode: invite.classCode } : {});
  return noContent();
});
