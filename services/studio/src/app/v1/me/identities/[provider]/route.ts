import { isProvider } from "@/lib/auth/oauth";
import { fail, noContent, route } from "@/lib/http";
import { disconnect } from "@/lib/service/signup";

/** Disconnects a Google or Microsoft account from your own account. */
export const DELETE = route<{ provider: string }>(async (_req, { params, actor }) => {
  if (!isProvider(params.provider)) throw fail.notFound("There is no such sign-in.");
  await disconnect(actor, params.provider);
  return noContent();
});
