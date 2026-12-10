import { json, readJson, route } from "@/lib/http";
import { record } from "@/lib/auth/core";
import { createToken, listTokens } from "@/lib/service/accounts";

export const GET = route(async (_req, { actor }) => json(await listTokens(actor)));
export const POST = route(async (req, { actor }) => {
  const token = await createToken(actor, await readJson(req));
  await record(actor, "token_created", {}, { label: token.label });
  return json(token, 201);
});
