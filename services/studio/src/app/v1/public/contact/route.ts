import { noContent, preflight, readJson, route } from "@/lib/http";
import { submitInquiry } from "@/lib/service/inquiries";

/** The public contact form. Rate limited; the message is saved for the school admin. */
export const POST = route(async (req) => {
  await submitInquiry(req, await readJson(req));
  return noContent();
}, { public: true });
export const OPTIONS = preflight(false);
