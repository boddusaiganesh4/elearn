import { json, preflight, route } from "@/lib/http";
import { me } from "@/lib/service/accounts";

export const GET = route(async (_req, { actor }) => json(await me(actor)), { students: true });
export const OPTIONS = preflight(false);
