import { preflight, readJson, route } from "@/lib/http";
import { register } from "@/lib/service/signup";

/** A teacher or reviewer makes their own account (SELF_SIGNUP). The school admin verifies it before it can use classes. */
export const POST = route(async (req) => register(req, await readJson(req)), { public: true });
export const OPTIONS = preflight(false);
