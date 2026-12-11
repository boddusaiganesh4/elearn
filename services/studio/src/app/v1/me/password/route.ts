import { noContent, preflight, readJson, route } from "@/lib/http";
import { record } from "@/lib/auth/core";
import { changePassword } from "@/lib/service/accounts";

export const PUT = route(async (req, { actor }) => {
  await changePassword(actor, await readJson(req), req);
  await record(actor, "password_changed");
  return noContent();
}, { students: true });
export const OPTIONS = preflight(false);
