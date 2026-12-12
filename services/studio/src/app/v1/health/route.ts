import { json, preflight, route } from "@/lib/http";
import { serviceStatus } from "@/lib/service/status";

/** ?services=1 also says whether the pipeline and the registry answer (checked at most every 15 seconds). */
export const GET = route(async (req) => {
  if (!new URL(req.url).searchParams.has("services")) return json({ status: "ok" });
  return json({ status: "ok", services: await serviceStatus() });
}, { public: true });
export const OPTIONS = preflight(true);
