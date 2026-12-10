import { json, route } from "@/lib/http";
import { passkeyLoginOptions } from "@/lib/service/accounts";

export const POST = route(async () => json(await passkeyLoginOptions()), { public: true });
