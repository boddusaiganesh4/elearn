import { json, readJson, route } from "@/lib/http";
import { record } from "@/lib/auth/core";
import { createInvite, listInvites } from "@/lib/service/accounts";

/** Admins see every invite; a class teacher passes ?classCode= and sees that class's invites. */
export const GET = route(async (req, { actor }) => {
  const classCode = new URL(req.url).searchParams.get("classCode") ?? undefined;
  if (actor.role !== "admin" && !classCode) return json([]);
  if (classCode) {
    const { requireClassRole } = await import("@/lib/auth/core");
    await requireClassRole(actor, classCode, "teacher");
  }
  return json(await listInvites(actor, classCode));
});
export const POST = route(async (req, { actor }) => {
  const invite = await createInvite(actor, await readJson(req));
  await record(actor, "invite_created", invite.classCode ? { classCode: invite.classCode } : {}, { role: invite.role, classRole: invite.classRole ?? null });
  return json(invite, 201);
});
