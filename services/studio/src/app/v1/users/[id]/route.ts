import { json, readJson, route } from "@/lib/http";
import { record } from "@/lib/auth/core";
import { removeAccount, updateUser } from "@/lib/service/accounts";

export const PATCH = route<{ id: string }>(async (req, { params, actor }) => {
  const user = await updateUser(actor, params.id, await readJson(req));
  await record(actor, "user_updated", {}, { email: user.email, role: user.role, disabled: user.disabled });
  return json(user);
}, { admin: true });

/** {"confirmEmail": their address}. The account is erased; the activity log keeps only that an account was deleted. */
export const DELETE = route<{ id: string }>(async (req, { params, actor }) => {
  await removeAccount(actor, params.id, await readJson(req));
  return new Response(null, { status: 204 });
}, { admin: true });
