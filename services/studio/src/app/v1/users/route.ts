import { json, readJson, route } from "@/lib/http";
import { record } from "@/lib/auth/core";
import { createUser, listUsers } from "@/lib/service/accounts";

export const GET = route(async () => json(await listUsers()), { admin: true });

/** Creates an account with a temporary password, returned once. */
export const POST = route(async (req, { actor }) => {
  const made = await createUser(await readJson(req));
  await record(actor, "user_created", {}, { email: made.user.email, role: made.user.role });
  return json(made, 201);
}, { admin: true });
