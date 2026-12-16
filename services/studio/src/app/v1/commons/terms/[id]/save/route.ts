import { noContent, route } from "@/lib/http";
import { setSaved } from "@/lib/service/commons";

export const PUT = route<{ id: string }>(async (_req, { params, actor }) => {
  await setSaved(actor, params.id, true);
  return noContent();
});

export const DELETE = route<{ id: string }>(async (_req, { params, actor }) => {
  await setSaved(actor, params.id, false);
  return noContent();
});
