import { json, route } from "@/lib/http";
import { pendingSignup } from "@/lib/service/signup";

/** Who is half way through signing up with Google or Microsoft. */
export const GET = route(async (req) => json(await pendingSignup(req)), { public: true });
