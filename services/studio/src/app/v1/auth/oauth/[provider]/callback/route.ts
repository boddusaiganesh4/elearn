import { isProvider } from "@/lib/auth/oauth";
import { fail, route } from "@/lib/http";
import { finishOAuth } from "@/lib/service/signup";

/** Where Google or Microsoft sends the browser back. */
export const GET = route<{ provider: string }>(async (req, { params }) => {
  if (!isProvider(params.provider)) throw fail.notFound("There is no such sign-in.");
  return finishOAuth(req, params.provider);
}, { public: true });
