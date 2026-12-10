"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState, useSyncExternalStore } from "react";
import { browserSupportsWebAuthn, startAuthentication, startRegistration } from "@simplewebauthn/browser";
import { t } from "@/i18n";
import { ErrorAlert, Field } from "@/components/common";
import { api, get, post } from "@/lib/web/api";
import { setToken, clearToken } from "@/lib/web/session";

type Config = { sharedToken: boolean; production: boolean; needsFirstAdmin: boolean };
type Mode = "passkey" | "invite" | "token";

const useSupportsPasskeys = () => useSyncExternalStore(() => () => {}, () => browserSupportsWebAuthn(), () => false);

/**
 * Sign-in (plan 6.2): a passkey first; a name and passphrase; an invite code for new people (school-issued, works
 * offline); and the shared token only in local mode. No puzzles or CAPTCHAs (WCAG 3.3.8).
 */
export default function Login() {
  const router = useRouter();
  const [config, setConfig] = useState<Config | null>(null);
  const [mode, setMode] = useState<Mode>("passkey");
  const [error, setError] = useState<unknown>(null);
  const [busy, setBusy] = useState(false);
  const [login, setLogin] = useState({ name: "", passphrase: "" });
  const [inv, setInv] = useState({ code: "", name: "", passphrase: "" });
  const [token, setTokenValue] = useState("");
  const [welcome, setWelcome] = useState<string | null>(null);
  const passkeys = useSupportsPasskeys();

  useEffect(() => {
    get<Config>("/v1/auth/config").then(setConfig).catch(setError);
    const code = new URLSearchParams(window.location.search).get("invite");
    if (code) {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- read ?invite= once on mount (no SSR access to the URL)
      setMode("invite");
      setInv((v) => ({ ...v, code }));
    }
  }, []);

  async function run(fn: () => Promise<void>) {
    setBusy(true);
    setError(null);
    try {
      await fn();
    } catch (e) {
      setError(e);
    } finally {
      setBusy(false);
    }
  }

  const done = () => router.replace("/");

  const withPasskey = () => run(async () => {
    clearToken();
    const { challengeId, options } = await post<{ challengeId: string; options: never }>("/v1/auth/passkey/options");
    const response = await startAuthentication({ optionsJSON: options });
    await post("/v1/auth/passkey", { challengeId, response });
    done();
  });

  const withPassphrase = (e: React.FormEvent) => {
    e.preventDefault();
    void run(async () => {
      clearToken();
      await post("/v1/auth/passphrase", login);
      done();
    });
  };

  const withInvite = (e: React.FormEvent) => {
    e.preventDefault();
    void run(async () => {
      clearToken();
      const r = await post<{ user: { name: string } }>("/v1/auth/invites/redeem", { code: inv.code, name: inv.name, ...(inv.passphrase ? { passphrase: inv.passphrase } : {}) });
      setWelcome(r.user.name);
    });
  };

  const addPasskeyNow = () => run(async () => {
    const { challengeId, options } = await post<{ challengeId: string; options: never }>("/v1/me/passkeys/options");
    const response = await startRegistration({ optionsJSON: options });
    await post("/v1/me/passkeys", { challengeId, response, label: t("passkeyDefaultLabel") });
    done();
  });

  const withToken = (e: React.FormEvent) => {
    e.preventDefault();
    void run(async () => {
      setToken(token.trim());
      try {
        await api("/v1/me");
      } catch (err) {
        clearToken();
        throw err;
      }
      done();
    });
  };

  if (welcome) {
    return (
      <div className="page page-narrow">
        <section className="card stack" aria-labelledby="wl">
          <h1 id="wl">{t("welcomeTitle", { name: welcome })}</h1>
          <p>{t("welcomeHelp")}</p>
          <ErrorAlert error={error} />
          {passkeys && <button className="primary" disabled={busy} onClick={() => void addPasskeyNow()}>{t("addPasskey")}</button>}
          <button disabled={busy} onClick={done}>{inv.passphrase ? t("continue") : t("addPasskeyLater")}</button>
          {!inv.passphrase && <p className="hint">{t("welcomeNoPassphrase")}</p>}
        </section>
      </div>
    );
  }

  const tabs: { id: Mode; label: string }[] = [
    { id: "passkey", label: t("signInTab") },
    { id: "invite", label: t("inviteTab") },
    ...(config?.sharedToken ? [{ id: "token" as Mode, label: t("tokenTab") }] : []),
  ];

  return (
    <div className="page page-narrow">
      <h1>{t("loginTitle")}</h1>
      {config?.needsFirstAdmin && <p className="notice" role="note">{t("firstAdminHelp")}</p>}
      <div role="tablist" aria-label={t("loginTitle")} className="tabs">
        {tabs.map((x) => (
          <button key={x.id} role="tab" id={`tab-${x.id}`} aria-selected={mode === x.id} aria-controls={`panel-${x.id}`} onClick={() => { setMode(x.id); setError(null); }}>
            {x.label}
          </button>
        ))}
      </div>
      <ErrorAlert error={error} />

      {mode === "passkey" && (
        <section className="card stack" role="tabpanel" id="panel-passkey" aria-labelledby="tab-passkey">
          {passkeys ? (
            <>
              <button className="primary" disabled={busy} onClick={() => void withPasskey()}>{t("signInPasskey")}</button>
              <p className="hint">{t("signInPasskeyHelp")}</p>
            </>
          ) : <p className="notice" role="note">{t("noPasskeySupport")}</p>}
          <form className="stack" onSubmit={withPassphrase} aria-labelledby="pp-h">
            <h2 id="pp-h">{t("passphraseSignIn")}</h2>
            <Field id="ln" label={t("yourName")}>
              <input id="ln" autoComplete="username" required value={login.name} onChange={(e) => setLogin({ ...login, name: e.target.value })} />
            </Field>
            <Field id="lp" label={t("passphrase")}>
              <input id="lp" type="password" autoComplete="current-password" required value={login.passphrase} onChange={(e) => setLogin({ ...login, passphrase: e.target.value })} />
            </Field>
            <button disabled={busy || !login.name.trim() || !login.passphrase}>{t("signIn")}</button>
          </form>
        </section>
      )}

      {mode === "invite" && (
        <form className="card stack" role="tabpanel" id="panel-invite" aria-labelledby="tab-invite" onSubmit={withInvite}>
          <p className="hint">{t("inviteHelp")}</p>
          <Field id="ic" label={t("inviteCode")}>
            <input id="ic" required autoComplete="one-time-code" autoCapitalize="characters" spellCheck={false} value={inv.code} onChange={(e) => setInv({ ...inv, code: e.target.value })} />
          </Field>
          <Field id="in" label={t("yourName")}>
            <input id="in" autoComplete="name" required value={inv.name} onChange={(e) => setInv({ ...inv, name: e.target.value })} />
          </Field>
          <Field id="ip" label={t("choosePassphraseOptional")}>
            <input id="ip" type="password" autoComplete="new-password" aria-describedby="ip-help" value={inv.passphrase} onChange={(e) => setInv({ ...inv, passphrase: e.target.value })} />
          </Field>
          <p id="ip-help" className="hint">{t("passphraseRules")}</p>
          <button className="primary" disabled={busy || !inv.code.trim() || !inv.name.trim()}>{t("joinStudio")}</button>
        </form>
      )}

      {mode === "token" && config?.sharedToken && (
        <form className="card stack" role="tabpanel" id="panel-token" aria-labelledby="tab-token" onSubmit={withToken}>
          <p className="notice" role="note">{t("tokenLocalOnly")}</p>
          <p className="hint">{t("loginHelp")}</p>
          <Field id="token" label={t("token")}>
            <input id="token" type="password" autoComplete="off" required value={token} onChange={(e) => setTokenValue(e.target.value)} />
          </Field>
          <button className="primary" disabled={busy || !token.trim()}>{t("signIn")}</button>
        </form>
      )}
    </div>
  );
}
