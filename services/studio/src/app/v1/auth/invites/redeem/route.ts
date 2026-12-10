import { json, readJson, route } from "@/lib/http";
import { record, startSession } from "@/lib/auth/core";
import { redeemInvite } from "@/lib/service/accounts";

export const POST = route(async (req) => {
  const { user, classCode } = await redeemInvite(req, await readJson(req));
  const actor = { userId: user.id, name: user.name, role: user.role, via: "session" as const };
  await record(actor, "invite_redeemed", classCode ? { classCode } : {}, { role: user.role });
  return json({ user }, 201, { "Set-Cookie": await startSession(user.id) });
}, { public: true });
