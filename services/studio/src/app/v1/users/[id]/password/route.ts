import { json, readJson, route } from "@/lib/http";
import { record } from "@/lib/auth/core";
import { adminPassword } from "@/lib/service/accounts";

/** {"mode":"temporary"} sets a temporary password (returned once); {"mode":"email"} emails a reset link. */
export const POST = route<{ id: string }>(async (req, { params, actor }) => {
  const result = await adminPassword(params.id, await readJson(req));
  await record(actor, "user_updated", {}, { userId: params.id, password: result.temporaryPassword ? "temporary" : "reset link sent" });
  return json(result);
}, { admin: true });
