"use client";

import { Suspense, useEffect, useState } from "react";
import { t } from "@/i18n";
import { Loading, fmtTime } from "@/components/common";
import { PasswordForm } from "@/components/password";
import { get, put } from "@/lib/web/api";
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
  const current = tab;
  return (
    <div className="page page-narrow">
      <h1>{t("settingsTitle")}</h1>
      <div role="tablist" aria-label={t("settingsTitle")} className="tabs">
        {TABS.map((x) => (
          <button key={x} role="tab" id={`st-${x}`} aria-selected={current === x} aria-controls={`sp-${x}`} onClick={() => setTab(x)}>{t(`settingsTab_${x}`)}</button>
        ))}
      </div>
      <div role="tabpanel" id={`sp-${current}`} aria-labelledby={`st-${current}`}>
        {current === "account" && <Account />}
        {current === "service" && <Service />}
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
        <PasswordForm current submitLabel={t("savePassword")} onSubmit={async (v) => {
          setNotice("");
          await put("/v1/me/password", v);
          setNotice(t("passwordSaved"));
        }} />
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
