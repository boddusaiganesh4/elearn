import { json, route } from "@/lib/http";
import { commons } from "@/lib/service/commons";

/** Shared terms, the caller's chapter glossaries and the locked terms they could share. */
export const GET = route(async (_req, { actor }) => json(await commons(actor)));
