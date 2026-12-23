import { json, preflight, readJson, route } from "@/lib/http";
import { downloadToken } from "@/lib/service/downloads";

/** For the learner app: a short-lived token to download a class's restricted chapters from the registry. */
export const POST = route(async (req, { actor }) => json(await downloadToken(actor, await readJson(req))), { students: true });
export const OPTIONS = preflight(false);
