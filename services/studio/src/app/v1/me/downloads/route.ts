import { noContent, preflight, readJson, route } from "@/lib/http";
import { reportDownload } from "@/lib/service/downloads";

/** The learner app reports a finished download, so the teacher can see how many students have a chapter. */
export const POST = route(async (req, { actor }) => {
  await reportDownload(actor, await readJson(req));
  return noContent();
}, { students: true });
export const OPTIONS = preflight(false);
