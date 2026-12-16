import { json, readJson, route } from "@/lib/http";
import { shareTerms } from "@/lib/service/commons";

export const POST = route(async (req, { actor }) => json(await shareTerms(actor, await readJson(req)), 201));
