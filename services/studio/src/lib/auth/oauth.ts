/**
 * "Continue with Google / Microsoft": the OpenID Connect authorization code flow with PKCE, state and nonce. The ID token
 * comes straight from the provider's token endpoint over TLS, in answer to our client secret, so its claims are checked
 * (issuer, audience, expiry, nonce) without fetching signing keys (OpenID Connect Core 3.1.3.7).
 */
import { env } from "@/lib/env";
import { randomSecret } from "@/lib/auth/core";
import crypto from "node:crypto";

export const PROVIDERS = ["google", "microsoft"] as const;
export type Provider = (typeof PROVIDERS)[number];
export const isProvider = (value: string): value is Provider => (PROVIDERS as readonly string[]).includes(value);
export const PROVIDER_NAME: Record<Provider, string> = { google: "Google", microsoft: "Microsoft" };

export type Identity = {
  provider: Provider;
  /** The provider's own, stable id for the person. */
  subject: string;
  email: string;
  name: string;
  /** True only when the provider is authoritative for the address, so it may be matched to an existing account. */
  emailTrusted: boolean;
};

export const configured = (p: Provider) => !!(env()[p].clientId && env()[p].clientSecret);
export const redirectUri = (p: Provider) => `${env().origin}/v1/auth/oauth/${p}/callback`;

function endpoints(p: Provider) {
  if (p === "google") return { authorize: "https://accounts.google.com/o/oauth2/v2/auth", token: "https://oauth2.googleapis.com/token" };
  const base = `https://login.microsoftonline.com/${encodeURIComponent(env().microsoft.tenant)}/oauth2/v2.0`;
  return { authorize: `${base}/authorize`, token: `${base}/token` };
}

export type Flow = { state: string; verifier: string; nonce: string };
export const newFlow = (): Flow => ({ state: randomSecret(), verifier: randomSecret(), nonce: randomSecret(16) });

export function authorizeUrl(p: Provider, flow: Flow): string {
  const query = new URLSearchParams({
    client_id: env()[p].clientId,
    redirect_uri: redirectUri(p),
    response_type: "code",
    scope: "openid profile email",
    state: flow.state,
    nonce: flow.nonce,
    code_challenge: crypto.createHash("sha256").update(flow.verifier).digest("base64url"),
    code_challenge_method: "S256",
    prompt: "select_account",
  });
  return `${endpoints(p).authorize}?${query}`;
}

type Claims = Record<string, unknown>;

const text = (v: unknown) => (typeof v === "string" ? v.trim() : "");

/** The claims of an ID token from the token endpoint, turned into who signed in. Throws when anything does not fit. */
export function identityFrom(p: Provider, claims: Claims, nonce: string): Identity {
  const { clientId, ...rest } = env()[p] as { clientId: string; tenant?: string };
  const bad = (what: string) => new Error(`ID token: ${what}`);
  const audience = Array.isArray(claims.aud) ? claims.aud : [claims.aud];
  if (!audience.includes(clientId)) throw bad("made for another application");
  if (typeof claims.exp !== "number" || claims.exp * 1000 < Date.now() - 60_000) throw bad("expired");
  if (claims.nonce !== nonce) throw bad("nonce does not match");
  const sub = text(claims.sub);
  if (!sub) throw bad("no subject");

  let subject = sub;
  let email = text(claims.email).toLowerCase();
  let emailTrusted = false;
  if (p === "google") {
    if (claims.iss !== "https://accounts.google.com" && claims.iss !== "accounts.google.com") throw bad("wrong issuer");
    // Google is authoritative for Gmail addresses and for verified addresses of a Workspace domain (the hd claim).
    emailTrusted = email.endsWith("@gmail.com") || (claims.email_verified === true && !!text(claims.hd));
  } else {
    const tid = text(claims.tid);
    if (!tid || claims.iss !== `https://login.microsoftonline.com/${tid}/v2.0`) throw bad("wrong issuer");
    const wanted = rest.tenant ?? "common";
    if (!["common", "organizations", "consumers"].includes(wanted) && /^[0-9a-f-]{36}$/i.test(wanted) && wanted.toLowerCase() !== tid.toLowerCase()) throw bad("another organisation");
    subject = `${tid}:${text(claims.oid) || sub}`;
    // A Microsoft email claim can be changed by its owner ("nOAuth"): trust it only when Microsoft says the domain owner verified it.
    emailTrusted = claims.xms_edov === true || claims.xms_edov === "1" || claims.xms_edov === "true";
    email ||= text(claims.preferred_username).toLowerCase();
  }
  if (!email.includes("@")) throw bad("no email address");
  return { provider: p, subject, email, name: text(claims.name) || email.split("@")[0], emailTrusted };
}

/** Swaps the code from the callback for the person's identity. */
export async function redeem(p: Provider, code: string, flow: Pick<Flow, "verifier" | "nonce">): Promise<Identity> {
  const { clientId, clientSecret } = env()[p];
  const res = await fetch(endpoints(p).token, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded", Accept: "application/json" },
    body: new URLSearchParams({ grant_type: "authorization_code", code, client_id: clientId, client_secret: clientSecret, redirect_uri: redirectUri(p), code_verifier: flow.verifier }),
    signal: AbortSignal.timeout(10_000),
  });
  const body = (await res.json().catch(() => ({}))) as { id_token?: unknown; error?: unknown };
  if (!res.ok || typeof body.id_token !== "string") throw new Error(`token endpoint answered ${res.status} ${text(body.error)}`);
  const payload = body.id_token.split(".")[1] ?? "";
  return identityFrom(p, JSON.parse(Buffer.from(payload, "base64url").toString("utf-8")) as Claims, flow.nonce);
}
