import { isProvider } from "@/lib/auth/oauth";
import { fail, route } from "@/lib/http";
import { startOAuth } from "@/lib/service/signup";

/** The "Continue with Google / Microsoft" link. ?intent=link connects the account of the person signed in. */
export const GET = route<{ provider: string }>(async (req, { params }) => {
  if (!isProvider(params.provider)) throw fail.notFound("There is no such sign-in.");
  return startOAuth(req, params.provider);
}, { public: true });
