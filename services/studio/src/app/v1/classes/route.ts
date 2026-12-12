import { json, readJson, preflight, route } from "@/lib/http";
import { record, requireApproved, requireNotReviewer } from "@/lib/auth/core";
import { createClass, listClasses, parseCreateClass } from "@/lib/service/classes";

export const GET = route(async (_req, { actor }) => json(await listClasses(actor)));
export const POST = route(async (req, { actor }) => {
  requireNotReviewer(actor);
  requireApproved(actor);
  const created = await createClass(parseCreateClass(await readJson(req)), actor);
  await record(actor, "class_created", { classCode: created.classCode });
  return json(created, 201);
});
export const OPTIONS = preflight(false);
