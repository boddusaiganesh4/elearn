import { json, route } from "@/lib/http";
import { me } from "@/lib/service/accounts";

export const GET = route(async (_req, { actor }) => json(await me(actor)));
