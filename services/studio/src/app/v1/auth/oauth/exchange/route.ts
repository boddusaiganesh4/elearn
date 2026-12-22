import { json, preflight, readJson, route } from "@/lib/http";
import { exchangeAppCode } from "@/lib/service/signup";

/** The learner app swaps the one-time code from "Continue with Google / Microsoft" for its session. Public: the code is the proof. */
export const POST = route(async (req) => json(await exchangeAppCode(req, await readJson(req))), { public: true });
export const OPTIONS = preflight(true);
