import { noContent, readJson, route } from "@/lib/http";
import { setVerified } from "@/lib/service/commons";

export const PUT = route<{ id: string }>(async (req, { params }) => {
  await setVerified(params.id, await readJson(req));
  return noContent();
}, { admin: true });
