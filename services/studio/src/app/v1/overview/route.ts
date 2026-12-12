import { json, preflight, route } from "@/lib/http";
import { overview } from "@/lib/service/overview";

export const GET = route(async (_req, { actor }) => json(await overview(actor)));
export const OPTIONS = preflight(false);
