import { json, noContent, preflight, readJson, route } from "@/lib/http";
import { endSession } from "@/lib/auth/core";
import { deleteAccount, me } from "@/lib/service/accounts";

export const GET = route(async (_req, { actor }) => json(await me(actor)), { students: true });

/** Delete my own account (password, or the typed email for Google/Microsoft-only accounts). Irreversible. */
export const DELETE = route(async (req, { actor }) => {
  await deleteAccount(actor, await readJson(req), req);
  return new Response(null, { status: 204, headers: { "Set-Cookie": await endSession(req) } });
}, { students: true });
export const OPTIONS = preflight(false);
