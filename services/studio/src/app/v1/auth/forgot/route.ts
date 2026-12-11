import { json, preflight, readJson, route } from "@/lib/http";
import { requestPasswordReset } from "@/lib/service/accounts";

/** Always 202 with the same message, whether or not the email has an account (OWASP). */
export const POST = route(async (req) => {
  await requestPasswordReset(req, await readJson(req));
  return json({ message: "If an account uses that email address, a link to reset the password is on its way." }, 202);
}, { public: true });
export const OPTIONS = preflight(true);
