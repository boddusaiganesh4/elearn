import { json, route } from "@/lib/http";
import { passkeyRegistrationOptions } from "@/lib/service/accounts";

export const POST = route(async (_req, { actor }) => json(await passkeyRegistrationOptions(actor)));
