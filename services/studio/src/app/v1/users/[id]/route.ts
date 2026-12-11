import { json, readJson, route } from "@/lib/http";
import { record } from "@/lib/auth/core";
import { updateUser } from "@/lib/service/accounts";

export const PATCH = route<{ id: string }>(async (req, { params, actor }) => {
  const user = await updateUser(actor, params.id, await readJson(req));
  await record(actor, "user_updated", {}, { email: user.email, role: user.role, disabled: user.disabled });
  return json(user);
}, { admin: true });
