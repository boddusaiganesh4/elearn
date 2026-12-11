import { json, preflight, readJson, route } from "@/lib/http";
import { CLIENT_HEADER, newSession, record, sessionCookie } from "@/lib/auth/core";
import { ApiError } from "@/lib/http-errors";
import { login } from "@/lib/service/accounts";

/**
 * Email and password sign-in for everyone. The studio page (X-Studio-Client: web) gets an HttpOnly session cookie;
 * the learner app and scripts get the session token in the body and send it as `Authorization: Bearer <token>`.
 */
export const POST = route(async (req) => {
  const u = await login(req, await readJson(req));
  const web = req.headers.get(CLIENT_HEADER) === "web";
  if (web && u.role === "student") throw new ApiError(403, "forbidden", "Students sign in on the learner app, not the studio.");
  const session = await newSession(u.id, web ? "web" : "app");
  await record({ userId: u.id, name: u.name }, "sign_in", {}, { client: web ? "web" : "app" });
  const user = { id: u.id, name: u.name, email: u.email, role: u.role, mustChangePassword: u.mustChangePassword };
  if (web) return json({ user }, 200, { "Set-Cookie": sessionCookie(session.token, session.maxAgeSeconds) });
  return json({ user, token: session.token, expiresAt: session.expiresAt.toISOString() });
}, { public: true });
export const OPTIONS = preflight(true);
