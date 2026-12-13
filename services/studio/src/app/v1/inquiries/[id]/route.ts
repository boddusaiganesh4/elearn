import { json, noContent, preflight, readJson, route } from "@/lib/http";
import { removeInquiry, setHandled } from "@/lib/service/inquiries";

export const PATCH = route<{ id: string }>(async (req, { params }) => json(await setHandled(params.id, await readJson(req))), { admin: true });
export const DELETE = route<{ id: string }>(async (_req, { params }) => {
  await removeInquiry(params.id);
  return noContent();
}, { admin: true });
export const OPTIONS = preflight(false);
