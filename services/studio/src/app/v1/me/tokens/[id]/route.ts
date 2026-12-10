import { noContent, route } from "@/lib/http";
import { record } from "@/lib/auth/core";
import { revokeToken } from "@/lib/service/accounts";

export const DELETE = route<{ id: string }>(async (_req, { params, actor }) => {
  await revokeToken(actor, params.id);
  await record(actor, "token_revoked");
  return noContent();
});
