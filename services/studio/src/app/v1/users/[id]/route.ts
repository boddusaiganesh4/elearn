import { json, readJson, route } from "@/lib/http";
import { record } from "@/lib/auth/core";
import { updateUser } from "@/lib/service/accounts";

export const PATCH = route<{ id: string }>(async (req, { params, actor }) => {
  const body = await readJson(req);
  const user = await updateUser(actor, params.id, body);
  await record(actor, "user_updated", {}, { user: user.name, role: user.role, disabled: user.disabled });
  return json(user);
}, { admin: true });
