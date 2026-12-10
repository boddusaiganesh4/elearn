import { noContent, readJson, route } from "@/lib/http";
import { record } from "@/lib/auth/core";
import { changePassphrase } from "@/lib/service/accounts";

export const PUT = route(async (req, { actor }) => {
  await changePassphrase(actor, await readJson(req), req);
  await record(actor, "passphrase_changed");
  return noContent();
});
