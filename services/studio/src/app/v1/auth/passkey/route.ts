import { json, readJson, route } from "@/lib/http";
import { record, startSession } from "@/lib/auth/core";
import { signInWithPasskey } from "@/lib/service/accounts";

export const POST = route(async (req) => {
  const user = await signInWithPasskey(req, await readJson(req));
  await record({ userId: user.id, name: user.name, role: user.role, via: "session" }, "sign_in", {}, { method: "passkey" });
  return json({ user }, 200, { "Set-Cookie": await startSession(user.id) });
}, { public: true });
