import { EVENTS_URL } from "./config";
import { problemFrom, request } from "./http";

/**
 * Sign-in for the learner app, against the studio (the same server that takes learner events).
 * The session token is kept in IndexedDB so the app keeps working offline after the first sign-in.
 */
export interface Account {
  token: string;
  expiresAt: string;
  userId: string;
  email: string;
  name: string;
  role: string;
  mustChangePassword: boolean;
  /**
   * "voice": the teacher chose the big voice bubble as this student's first screen. Private to the student, so it is kept
   * only here and never put in an event, a log or anything sent to the tutor.
   */
  home?: AppHome;
}
export type AppHome = "standard" | "voice";
export interface MyClass {
  classCode: string;
  name: string;
  language: string;
  role: string;
}

const json = (body: unknown, token?: string): RequestInit => ({
  method: "POST",
  headers: { "Content-Type": "application/json", ...(token ? { Authorization: `Bearer ${token}` } : {}) },
  body: JSON.stringify(body),
});

/** Problem detail from the studio, for showing to the person (it is written for people). */
export class AccountError extends Error {
  constructor(readonly status: number, message: string, readonly fields: Record<string, string> = {}) {
    super(message);
  }
}

async function fail(res: Response): Promise<AccountError> {
  let body: { detail?: string; title?: string; errors?: { path: string; message: string }[] } = {};
  try {
    body = (await res.clone().json()) as typeof body;
  } catch {
    await problemFrom(res);
  }
  const fields = Object.fromEntries((body.errors ?? []).map((e) => [e.path.replace(/^\//, ""), e.message]));
  return new AccountError(res.status, body.detail ?? body.title ?? `HTTP ${res.status}`, fields);
}

type SignedIn = { token: string; expiresAt: string; user: { id: string; email: string; name: string; role: string; mustChangePassword: boolean; home?: AppHome } };
const accountFrom = (body: SignedIn): Account => ({ token: body.token, expiresAt: body.expiresAt, userId: body.user.id, email: body.user.email, name: body.user.name, role: body.user.role, mustChangePassword: body.user.mustChangePassword, home: body.user.home });

export async function login(email: string, password: string): Promise<Account> {
  const res = await request(`${EVENTS_URL}/v1/auth/login`, json({ email, password }));
  if (!res.ok) throw await fail(res);
  return accountFrom((await res.json()) as SignedIn);
}

export type Provider = "google" | "microsoft";

/** The page that sends the browser to Google or Microsoft and then back to `returnTo` with a one-time code (or an error). */
export const oauthStartUrl = (provider: Provider, returnTo: string): string =>
  `${EVENTS_URL}/v1/auth/oauth/${provider}/start?client=app&return=${encodeURIComponent(returnTo)}`;

/** Swaps the one-time code from a Google or Microsoft sign-in for the app's session. */
export async function exchangeOAuthCode(code: string): Promise<Account> {
  const res = await request(`${EVENTS_URL}/v1/auth/oauth/exchange`, json({ code }));
  if (!res.ok) throw await fail(res);
  return accountFrom((await res.json()) as SignedIn);
}

export async function myClasses(token: string): Promise<MyClass[]> {
  const res = await request(`${EVENTS_URL}/v1/me/classes`, { headers: { Authorization: `Bearer ${token}` } });
  if (!res.ok) throw await fail(res);
  return (await res.json()) as MyClass[];
}

/** Which first screen the teacher chose. Undefined from a server that does not say. */
export async function myHome(token: string): Promise<AppHome | undefined> {
  const res = await request(`${EVENTS_URL}/v1/me`, { headers: { Authorization: `Bearer ${token}` } });
  if (!res.ok) throw await fail(res);
  return ((await res.json()) as { home?: AppHome }).home;
}

/** A short-lived token the registry asks for before giving a restricted chapter of this class. */
export async function downloadToken(token: string, classCode: string): Promise<string> {
  const res = await request(`${EVENTS_URL}/v1/me/download-token`, json({ classCode }, token));
  if (!res.ok) throw await fail(res);
  return ((await res.json()) as { token: string }).token;
}

export async function changePassword(token: string, current: string, password: string): Promise<void> {
  const res = await request(`${EVENTS_URL}/v1/me/password`, { ...json({ current, password }, token), method: "PUT" });
  if (!res.ok) throw await fail(res);
}

export async function forgotPassword(email: string): Promise<void> {
  const res = await request(`${EVENTS_URL}/v1/auth/forgot`, json({ email }));
  if (!res.ok) throw await fail(res);
}

export async function resetPassword(token: string, password: string): Promise<void> {
  const res = await request(`${EVENTS_URL}/v1/auth/reset`, json({ token, password }));
  if (!res.ok) throw await fail(res);
}

export async function logout(token: string): Promise<void> {
  await request(`${EVENTS_URL}/v1/auth/logout`, json({}, token)).catch(() => undefined);
}

export async function passwordMinLength(): Promise<number> {
  try {
    const res = await request(`${EVENTS_URL}/v1/auth/config`, { timeoutMs: 5000 });
    return res.ok ? ((await res.json()) as { passwordMinLength: number }).passwordMinLength : 8;
  } catch {
    return 8;
  }
}

/** Deletes the signed-in person's account on the server for good. The caller then erases what is on this phone. */
export async function deleteAccount(token: string, password: string): Promise<void> {
  const res = await request(`${EVENTS_URL}/v1/me`, { ...json({ password }, token), method: "DELETE" });
  if (!res.ok) throw await fail(res);
}
