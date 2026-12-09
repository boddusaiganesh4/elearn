import { json, preflight, route } from "@/lib/http";

export const GET = route(async () => json({ status: "ok" }), { public: true });
export const OPTIONS = preflight(true);
