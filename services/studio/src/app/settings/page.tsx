"use client";

import { useEffect, useState } from "react";
import { t } from "@/i18n";
import { ErrorAlert, Loading, fmtTime } from "@/components/common";
import { get } from "@/lib/web/api";

type Quota = { provider: string; requestsToday: number; estimatedDailyLimit?: number; paused: boolean; resumesAt?: string };

export default function Settings() {
  const [q, setQ] = useState<Quota | null>(null);
  const [error, setError] = useState<unknown>(null);
  useEffect(() => { get<Quota>("/v1/quota").then(setQ).catch(setError); }, []);
  return (
    <div className="page page-narrow">
      <h1>{t("settingsTitle")}</h1>
      <section className="card" aria-labelledby="qt">
        <h2 id="qt">{t("quotaTitle")}</h2>
        {error ? <p className="notice" role="status">{t("quotaUnavailable")}</p> : null}
        <ErrorAlert error={null} />
        {!q && !error ? <Loading /> : q && (
          <ul>
            <li>Provider: {q.provider}</li>
            <li>{t("quotaRequests", { n: q.requestsToday })}</li>
            {q.estimatedDailyLimit ? <li>{t("quotaLimit", { n: q.estimatedDailyLimit })}</li> : null}
            <li><span className={`chip ${q.paused ? "warn" : "ok"}`}>{q.paused ? t("quotaPaused", { time: fmtTime(q.resumesAt) }) : t("quotaRunning")}</span></li>
          </ul>
        )}
      </section>
    </div>
  );
}
