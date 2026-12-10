import { json, readJson, route } from "@/lib/http";
import { record } from "@/lib/auth/core";
import { listPasskeys, registerPasskey } from "@/lib/service/accounts";

export const GET = route(async (_req, { actor }) => json(await listPasskeys(actor)));
export const POST = route(async (req, { actor }) => {
  const passkey = await registerPasskey(actor, await readJson(req));
  await record(actor, "passkey_added", {}, { label: passkey.label });
  return json(passkey, 201);
});
