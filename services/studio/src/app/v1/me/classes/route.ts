import { json, preflight, route } from "@/lib/http";
import { myClasses } from "@/lib/service/accounts";

/** The classes of the signed-in person. The learner app installs these after sign-in. */
export const GET = route(async (_req, { actor }) => json(await myClasses(actor)), { students: true });
export const OPTIONS = preflight(false);
