import { noContent, route } from "@/lib/http";
import { withdrawTerm } from "@/lib/service/commons";

export const DELETE = route<{ id: string }>(async (_req, { params, actor }) => {
  await withdrawTerm(actor, params.id);
  return noContent();
});
