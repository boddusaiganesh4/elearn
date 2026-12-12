"use client";

import { Suspense, useEffect, useState } from "react";
import { Breadcrumb, Tabs } from "@/components/ui";
import { t } from "@/i18n";
import { ErrorAlert, Loading, fmtTime } from "@/components/common";
import { PasswordForm } from "@/components/password";
import { PROVIDER_NAMES, ProviderMark, useAuthConfig, type Provider } from "@/components/AuthParts";
import { del, get, post, put } from "@/lib/web/api";
import { useMe } from "@/lib/web/me";
import { useUrlParam } from "@/lib/web/urlState";

type Quota = { provider: string; requestsToday: number; estimatedDailyLimit?: number; paused: boolean; resumesAt?: string };

const TABS = ["account", "service"] as const;
type Tab = (typeof TABS)[number];

export default function SettingsPage() {
  return <Suspense fallback={<div className="page"><Loading /></div>}><Settings /></Suspense>;
}

function Settings() {
  const [tab, setTab] = useUrlParam<Tab>("tab", TABS, "account");
  return (
    <div className="page page-narrow">
      <Breadcrumb items={[{ label: t("navSettings") }]} />
      <h1>{t("settingsTitle")}</h1>
      <Tabs label={t("settingsTitle")} idBase="st" value={tab} onChange={setTab} tabs={TABS.map((x) => ({ id: x, label: t(`settingsTab_${x}`) }))} />
      <div role="tabpanel" id="st-panel" aria-labelledby={`st-tab-${tab}`}>
        {tab === "account" && <Account />}
        {tab === "service" && <Service />}
      </div>
    </div>
  );
}

// ---------------------------------------------------------------- your account

function Account() {
  const me = useMe();
  const [notice, setNotice] = useState("");
  if (!me) return <Loading />;
  return (
    <div className="stack">
      <section className="card stack" aria-labelledby="acc-h">
        <h2 id="acc-h">{t("accountTitle")}</h2>
        <p>{t("signedInAs", { name: me.name, role: t(`role_${me.role}`) })}</p>
        <p><span className="muted">{t("email")}:</span> {me.email}</p>
      </section>
      <section className="card stack" aria-labelledby="pw-h">
        <h2 id="pw-h">{t("changePasswordTitle")}</h2>
        {notice && <p className="notice ok" role="status">{notice}</p>}
        {me.hasPassword ? (
          <PasswordForm current submitLabel={t("savePassword")} onSubmit={async (v) => {
            setNotice("");
            await put("/v1/me/password", v);
            setNotice(t("passwordSaved"));
          }} />
        ) : (
          <>
            <p>{t("noPasswordHelp")}</p>
            <button type="button" onClick={() => void post("/v1/auth/forgot", { email: me.email }).then(() => setNotice(t("forgotSent"))).catch(() => setNotice(t("errorTitle")))}>{t("emailSetLink")}</button>
          </>
        )}
      </section>
      <ConnectedAccounts />
    </div>
  );
}

/** Google and Microsoft accounts that can sign in as you. Connecting goes to the provider and comes back here. */
function ConnectedAccounts() {
  const me = useMe();
  const config = useAuthConfig();
  const [gone, setGone] = useState<Provider[]>([]);
  const [error, setError] = useState<unknown>(null);
  const [came, setCame] = useState("");
  useEffect(() => {
    const query = new URLSearchParams(window.location.search);
    const linked = query.get("linked") as Provider | null;
    const failed = query.get("error");
    // eslint-disable-next-line react-hooks/set-state-in-effect -- read the query once on mount
    if (linked && PROVIDER_NAMES[linked]) setCame(t("linkedNotice", { name: PROVIDER_NAMES[linked] }));
    else if (failed === "in_use") setCame(t("oauth_in_use", { name: "" }));
    else if (failed === "cancelled") setCame(t("oauth_cancelled"));
    else if (failed) setCame(t("oauth_failed", { name: "Google / Microsoft" }));
  }, []);
  if (!me) return null;

  return (
    <section className="card stack" aria-labelledby="link-h">
      <h2 id="link-h">{t("connectedTitle")}</h2>
      <p className="muted">{t("connectedHelp")}</p>
      {came && <p className={`notice${new URLSearchParams(window.location.search).get("linked") ? " ok" : ""}`} role="status">{came}</p>}
      <ErrorAlert error={error} />
      <ul className="connect-list">
        {(["google", "microsoft"] as const).map((p) => {
          const linked = me.providers.includes(p) && !gone.includes(p);
          const name = PROVIDER_NAMES[p];
          return (
            <li key={p}>
              <ProviderMark provider={p} />
              <strong>{name}</strong>
              {linked && <span className="chip ok">{t("connected")}</span>}
              <span className="spacer" />
              {linked
                ? <button type="button" className="small" onClick={() => { setError(null); void del(`/v1/me/identities/${p}`).then(() => setGone((g) => [...g, p])).catch(setError); }}>{t("disconnectName", { name })}</button>
                : config?.providers[p]
                  ? <a className="btn small" href={`/v1/auth/oauth/${p}/start?intent=link`}>{t("connectName", { name })}</a>
                  : <span className="muted fine">{t("providerOffShort")}</span>}
            </li>
          );
        })}
      </ul>
    </section>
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
