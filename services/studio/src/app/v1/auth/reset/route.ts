import { noContent, preflight, readJson, route } from "@/lib/http";
import { record } from "@/lib/auth/core";
import { resetPassword } from "@/lib/service/accounts";

/** Sets a new password from an emailed link. Every session of the person ends; they sign in again. */
export const POST = route(async (req) => {
  const u = await resetPassword(req, await readJson(req));
  await record({ userId: u.id, name: u.name }, "password_reset");
  return noContent();
}, { public: true });
export const OPTIONS = preflight(true);
