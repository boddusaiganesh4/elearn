import { authenticate, endSession, record } from "@/lib/auth/core";
import { preflight, route } from "@/lib/http";

/** Public so an expired session can still clear its cookie. */
export const POST = route(async (req) => {
  const actor = await authenticate(req).catch(() => null);
  if (actor) await record(actor, "sign_out");
  return new Response(null, { status: 204, headers: { "Set-Cookie": await endSession(req) } });
}, { public: true });
export const OPTIONS = preflight(true);
