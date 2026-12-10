"use client";

import { Suspense, useCallback, useEffect, useState, useSyncExternalStore } from "react";
import { browserSupportsWebAuthn, startRegistration } from "@simplewebauthn/browser";
import { t } from "@/i18n";
import { ErrorAlert, Field, Loading, fmtTime, fmtWhen } from "@/components/common";
import { del, get, patch, post, put } from "@/lib/web/api";
import { isAccount, useMe, type Role } from "@/lib/web/me";
import { DownloadButton, InviteCode, type Invite } from "@/components/people";
import { useUrlParam } from "@/lib/web/urlState";

type Quota = { provider: string; requestsToday: number; estimatedDailyLimit?: number; paused: boolean; resumesAt?: string };
type Passkey = { id: string; label: string; createdAt: string; lastUsedAt?: string; backedUp: boolean };
type Token = { id: string; label: string; createdAt: string; lastUsedAt?: string };
type Person = { id: string; name: string; role: Role; disabled: boolean; hasPassphrase: boolean; passkeys: number };

const TABS = ["account", "people", "service"] as const;
type Tab = (typeof TABS)[number];
const useSupportsPasskeys = () => useSyncExternalStore(() => () => {}, () => browserSupportsWebAuthn(), () => false);

export default function SettingsPage() {
  return <Suspense fallback={<div className="page"><Loading /></div>}><Settings /></Suspense>;
}

function Settings() {
  const me = useMe();
  const [tab, setTab] = useUrlParam<Tab>("tab", TABS, "account");
  const visible = TABS.filter((x) => x !== "people" || me?.role === "admin");
  const current = visible.includes(tab) ? tab : "account";
  return (
    <div className="page page-narrow">
      <h1>{t("settingsTitle")}</h1>
      <div role="tablist" aria-label={t("settingsTitle")} className="tabs">
        {visible.map((x) => (
          <button key={x} role="tab" id={`st-${x}`} aria-selected={current === x} aria-controls={`sp-${x}`} onClick={() => setTab(x)}>{t(`settingsTab_${x}`)}</button>
        ))}
      </div>
      <div role="tabpanel" id={`sp-${current}`} aria-labelledby={`st-${current}`}>
        {current === "account" && <Account />}
        {current === "people" && <People />}
        {current === "service" && <Service />}
      </div>
    </div>
  );
}

// ---------------------------------------------------------------- your account

function Account() {
  const me = useMe();
  const passkeySupport = useSupportsPasskeys();
  const [keys, setKeys] = useState<Passkey[] | null>(null);
  const [tokens, setTokens] = useState<Token[] | null>(null);
  const [error, setError] = useState<unknown>(null);
  const [notice, setNotice] = useState("");
  const [pp, setPp] = useState({ current: "", passphrase: "" });
  const [newToken, setNewToken] = useState<string | null>(null);
  const [tokenLabel, setTokenLabel] = useState("");
  const [keyLabel, setKeyLabel] = useState("");

  const load = useCallback(async () => {
    try {
      setKeys(await get<Passkey[]>("/v1/me/passkeys"));
      setTokens(await get<Token[]>("/v1/me/tokens"));
    } catch (e) { setError(e); }
  }, []);
  // eslint-disable-next-line react-hooks/set-state-in-effect -- fetch on mount
  useEffect(() => { void load(); }, [load]);

  const act = async (fn: () => Promise<void>, done = "") => {
    setError(null);
    setNotice("");
    try { await fn(); setNotice(done); await load(); } catch (e) { setError(e); }
  };

  if (!me) return <Loading />;
  if (!isAccount(me)) {
    return (
      <section className="card stack">
        <h2>{t("accountTitle")}</h2>
        <p className="notice" role="note">{t("sharedTokenAccount")}</p>
      </section>
    );
  }

  const addKey = () => act(async () => {
    const { challengeId, options } = await post<{ challengeId: string; options: never }>("/v1/me/passkeys/options");
    const response = await startRegistration({ optionsJSON: options });
    await post("/v1/me/passkeys", { challengeId, response, label: keyLabel.trim() || t("passkeyDefaultLabel") });
    setKeyLabel("");
  }, t("passkeyAdded"));

  return (
    <div className="stack">
      <section className="card stack" aria-labelledby="acc-h">
        <h2 id="acc-h">{t("accountTitle")}</h2>
        <p>{t("signedInAs", { name: me.name, role: t(`role_${me.role}`) })}</p>
      </section>
      <ErrorAlert error={error} />
      {notice && <p className="notice ok" role="status">{notice}</p>}

      <section className="card stack" aria-labelledby="pk-h">
        <h2 id="pk-h">{t("passkeysTitle")}</h2>
        <p className="hint">{t("passkeysHelp")}</p>
        {keys === null ? <Loading /> : keys.length === 0 ? <p>{t("passkeysNone")}</p> : (
          <ul className="list">
            {keys.map((k) => (
              <li key={k.id} className="row" style={{ justifyContent: "space-between" }}>
                <span><strong>{k.label}</strong> <span className="muted">{t("addedOn", { date: fmtWhen(k.createdAt) })}{k.lastUsedAt ? `, ${t("lastUsed", { date: fmtWhen(k.lastUsedAt) })}` : ""}</span></span>
                <button className="small" onClick={() => void act(() => del(`/v1/me/passkeys/${encodeURIComponent(k.id)}`), t("passkeyRemoved"))}>
                  {t("remove")}<span className="sr-only"> {k.label}</span>
                </button>
              </li>
            ))}
          </ul>
        )}
        {passkeySupport ? (
          <div className="row">
            <Field id="kl" label={t("passkeyName")}><input id="kl" value={keyLabel} placeholder={t("passkeyDefaultLabel")} onChange={(e) => setKeyLabel(e.target.value)} /></Field>
            <button className="primary" onClick={() => void addKey()}>{t("addPasskey")}</button>
          </div>
        ) : <p className="notice" role="note">{t("noPasskeySupport")}</p>}
      </section>

      <form className="card stack" aria-labelledby="pp-h" onSubmit={(e) => { e.preventDefault(); void act(async () => { await put("/v1/me/passphrase", { ...(me.hasPassphrase ? { current: pp.current } : {}), passphrase: pp.passphrase }); setPp({ current: "", passphrase: "" }); }, t("passphraseSaved")); }}>
        <h2 id="pp-h">{me.hasPassphrase ? t("changePassphrase") : t("setPassphrase")}</h2>
        <p className="hint">{t("passphraseRules")}</p>
        {me.hasPassphrase && (
          <Field id="ppc" label={t("currentPassphrase")}><input id="ppc" type="password" autoComplete="current-password" required value={pp.current} onChange={(e) => setPp({ ...pp, current: e.target.value })} /></Field>
        )}
        <Field id="ppn" label={t("newPassphrase")}><input id="ppn" type="password" autoComplete="new-password" required value={pp.passphrase} onChange={(e) => setPp({ ...pp, passphrase: e.target.value })} /></Field>
        <button disabled={!pp.passphrase}>{t("save")}</button>
      </form>

      <section className="card stack" aria-labelledby="tk-h">
        <h2 id="tk-h">{t("tokensTitle")}</h2>
        <p className="hint">{t("tokensHelp")}</p>
        {newToken && (
          <div className="notice" role="status">
            <p>{t("tokenShownOnce")}</p>
            <code className="secret" tabIndex={0}>{newToken}</code>
          </div>
        )}
        {tokens && tokens.length > 0 && (
          <ul className="list">
            {tokens.map((k) => (
              <li key={k.id} className="row" style={{ justifyContent: "space-between" }}>
                <span><strong>{k.label}</strong> <span className="muted">{k.lastUsedAt ? t("lastUsed", { date: fmtWhen(k.lastUsedAt) }) : t("neverUsed")}</span></span>
                <button className="small" onClick={() => void act(() => del(`/v1/me/tokens/${k.id}`), t("tokenRevoked"))}>{t("revoke")}<span className="sr-only"> {k.label}</span></button>
              </li>
            ))}
          </ul>
        )}
        <form className="row" onSubmit={(e) => { e.preventDefault(); void act(async () => { const r = await post<{ token: string }>("/v1/me/tokens", { label: tokenLabel }); setNewToken(r.token); setTokenLabel(""); }); }}>
          <Field id="tl" label={t("tokenLabel")}><input id="tl" value={tokenLabel} onChange={(e) => setTokenLabel(e.target.value)} /></Field>
          <button>{t("createToken")}</button>
        </form>
      </section>
    </div>
  );
}

// ---------------------------------------------------------------- people (admins)

function People() {
  const me = useMe();
  const [people, setPeople] = useState<Person[] | null>(null);
  const [invites, setInvites] = useState<Invite[]>([]);
  const [made, setMade] = useState<Invite | null>(null);
  const [role, setRole] = useState<Role>("teacher");
  const [error, setError] = useState<unknown>(null);

  const load = useCallback(async () => {
    try {
      setPeople(await get<Person[]>("/v1/users"));
      setInvites(await get<Invite[]>("/v1/invites"));
    } catch (e) { setError(e); }
  }, []);
  // eslint-disable-next-line react-hooks/set-state-in-effect -- fetch on mount
  useEffect(() => { void load(); }, [load]);
  const act = async (fn: () => Promise<void>) => { setError(null); try { await fn(); await load(); } catch (e) { setError(e); } };

  return (
    <div className="stack">
      <ErrorAlert error={error} />
      <section className="card stack" aria-labelledby="inv-h">
        <h2 id="inv-h">{t("inviteSomeone")}</h2>
        <p className="hint">{t("inviteAdminHelp")}</p>
        <form className="row" onSubmit={(e) => { e.preventDefault(); void act(async () => setMade(await post<Invite>("/v1/invites", { role }))); }}>
          <Field id="ir" label={t("role")}>
            <select id="ir" value={role} onChange={(e) => setRole(e.target.value as Role)}>
              {(["teacher", "reviewer", "admin"] as const).map((r) => <option key={r} value={r}>{t(`role_${r}`)}</option>)}
            </select>
          </Field>
          <button className="primary">{t("createInvite")}</button>
        </form>
        {made?.code && <InviteCode invite={made} />}
        {invites.filter((i) => !i.used).length > 0 && (
          <>
            <h3>{t("openInvites")}</h3>
            <ul className="list">
              {invites.filter((i) => !i.used).map((i) => (
                <li key={i.id} className="row" style={{ justifyContent: "space-between" }}>
                  <span>{t(`role_${i.role}`)}{i.classCode ? ` · ${i.classCode}` : ""} <span className="muted">{t("expires", { date: fmtWhen(i.expiresAt) })}</span></span>
                  <button className="small" onClick={() => void act(() => del(`/v1/invites/${i.id}`))}>{t("revoke")}</button>
                </li>
              ))}
            </ul>
          </>
        )}
      </section>

      <section className="card stack" aria-labelledby="pp-h">
        <div className="row" style={{ justifyContent: "space-between" }}>
          <h2 id="pp-h">{t("peopleTitle")}</h2>
          <DownloadButton path="/v1/audit?format=csv" filename="activity.csv" />
        </div>
        {people === null ? <Loading /> : (
          <table className="table">
            <thead><tr><th scope="col">{t("personName")}</th><th scope="col">{t("role")}</th><th scope="col">{t("signInMethods")}</th><th scope="col">{t("status")}</th></tr></thead>
            <tbody>
              {people.map((p) => (
                <tr key={p.id}>
                  <th scope="row">{p.name}</th>
                  <td>
                    <label className="sr-only" htmlFor={`role-${p.id}`}>{t("roleFor", { name: p.name })}</label>
                    <select id={`role-${p.id}`} value={p.role} onChange={(e) => void act(async () => { await patch(`/v1/users/${p.id}`, { role: e.target.value }); })}>
                      {(["teacher", "reviewer", "admin"] as const).map((r) => <option key={r} value={r}>{t(`role_${r}`)}</option>)}
                    </select>
                  </td>
                  <td>{[p.passkeys ? t("nPasskeys", { n: p.passkeys }) : "", p.hasPassphrase ? t("passphrase") : ""].filter(Boolean).join(", ") || "—"}</td>
                  <td>
                    {p.id === me?.id ? <span className="muted">{t("you")}</span> : (
                      <button className="small" onClick={() => void act(async () => { await patch(`/v1/users/${p.id}`, { disabled: !p.disabled }); })}>
                        {p.disabled ? t("enable") : t("disable")}<span className="sr-only"> {p.name}</span>
                      </button>
                    )}
                    {p.disabled && <span className="chip bad">{t("disabled")}</span>}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>
    </div>
  );
}

// ---------------------------------------------------------------- service

function Service() {
  const [q, setQ] = useState<Quota | null>(null);
  const [error, setError] = useState<unknown>(null);
  useEffect(() => { get<Quota>("/v1/quota").then(setQ).catch(setError); }, []);
  return (
    <section className="card" aria-labelledby="qt">
      <h2 id="qt">{t("quotaTitle")}</h2>
      {error ? <p className="notice" role="status">{t("quotaUnavailable")}</p> : null}
      {!q && !error ? <Loading /> : q && (
        <ul>
          <li>Provider: {q.provider}</li>
          <li>{t("quotaRequests", { n: q.requestsToday })}</li>
          {q.estimatedDailyLimit ? <li>{t("quotaLimit", { n: q.estimatedDailyLimit })}</li> : null}
          <li><span className={`chip ${q.paused ? "warn" : "ok"}`}>{q.paused ? t("quotaPaused", { time: fmtTime(q.resumesAt) }) : t("quotaRunning")}</span></li>
        </ul>
      )}
    </section>
  );
}
