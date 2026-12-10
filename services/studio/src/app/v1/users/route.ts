import { json, route } from "@/lib/http";
import { listUsers } from "@/lib/service/accounts";

export const GET = route(async () => json(await listUsers()), { admin: true });
