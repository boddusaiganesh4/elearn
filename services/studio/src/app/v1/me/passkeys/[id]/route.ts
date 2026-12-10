import { noContent, route } from "@/lib/http";
import { record } from "@/lib/auth/core";
import { removePasskey } from "@/lib/service/accounts";

export const DELETE = route<{ id: string }>(async (_req, { params, actor }) => {
  await removePasskey(actor, params.id);
  await record(actor, "passkey_removed");
  return noContent();
});
