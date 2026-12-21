import { json, route } from "@/lib/http";
import { record } from "@/lib/auth/core";
import { assertClassCode, deleteClass, getClass } from "@/lib/service/classes";

export const GET = route<{ classCode: string }>(async (_req, { params }) => {
  assertClassCode(params.classCode);
  return json(await getClass(params.classCode));
}, { need: "member" });

/** Deletes the class, its chapters and its learner questions, and takes it out of the registry. A teacher of the class or an admin. */
export const DELETE = route<{ classCode: string }>(async (_req, { params, actor }) => {
  assertClassCode(params.classCode);
  const { name } = await getClass(params.classCode);
  const gone = await deleteClass(params.classCode);
  await record(actor, "class_deleted", { classCode: params.classCode }, { name, ...gone });
  return new Response(null, { status: 204 });
}, { need: "teacher" });
