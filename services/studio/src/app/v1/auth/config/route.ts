import { json, preflight, route } from "@/lib/http";
import { authConfig } from "@/lib/service/accounts";

/** What the sign-in page should offer. Public. */
export const GET = route(async () => json(await authConfig()), { public: true });
export const OPTIONS = preflight(true);
