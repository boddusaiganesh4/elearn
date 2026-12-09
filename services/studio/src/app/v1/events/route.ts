import { json, preflight, route } from "@/lib/http";
import { checkRate, ingestEvents, readEventsBody } from "@/lib/service/events";

export const POST = route(
  async (req) => {
    checkRate(req.headers.get("x-forwarded-for")?.split(",")[0].trim() ?? "local");
    return json(await ingestEvents(await readEventsBody(req)), 202);
  },
  { public: true },
);
export const OPTIONS = preflight(true);
