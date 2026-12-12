"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { t, type Key } from "@/i18n";
import { Loading, fmtWhen } from "@/components/common";
import { StatCards } from "@/components/StatCards";
import { fullDate, relativeTime } from "@/components/ui";
import { get } from "@/lib/web/api";
import { classTone } from "@/lib/web/classTheme";
import { useMe } from "@/lib/web/me";
import { attentionCount, attentionItems, useOverview } from "@/lib/web/overview";

type Quota = { requestsToday: number; estimatedDailyLimit?: number; paused: boolean; resumesAt?: string };

const ACTIONS: Record<string, Key> = {
  password_changed: "audit_password_changed", password_reset_requested: "audit_password_reset_requested", password_reset: "audit_password_reset",
  user_created: "audit_user_created", user_updated: "audit_user_updated", member_added: "audit_member_added", member_removed: "audit_member_removed",
  class_created: "audit_class_created", chapter_created: "audit_chapter_created", source_uploaded: "audit_source_uploaded", draft_generated: "audit_draft_generated",
  draft_saved: "audit_draft_saved", chapter_restarted: "audit_chapter_restarted", approved: "audit_approved", second_review: "audit_second_review", build_started: "audit_build_started",
  published: "audit_published", reply_sent: "audit_reply_sent",
};

export default function Dashboard() {
  const me = useMe();
  const { data } = useOverview();
  const [quota, setQuota] = useState<Quota | null>(null);
  useEffect(() => { get<Quota>("/v1/quota").then(setQuota).catch(() => setQuota(null)); }, []);

  if (!data) return <div className="page"><Loading /></div>;
  const items = attentionItems(data);
  const published = data.classes.reduce((n, c) => n + (c.counts?.published ?? 0), 0);
  const chapters = data.classes.reduce((n, c) => n + (c.counts?.chapters ?? 0), 0);
  const names = new Map(data.classes.map((c) => [c.classCode, c.name]));
  const titles = new Map(data.chapters.map((c) => [`${c.classCode}/${c.chapterId}`, c.title]));

  return (
    <div className="page">
      <header className="page-head hero">
        <div>
          <h1>{t("dashboardTitle", { name: me?.name.split(" ")[0] ?? "" })}</h1>
          <p className="muted">{t("dashboardHelp")}</p>
        </div>
        <div className="hero-side">
          <StatCards label={t("summary")} stats={[
            { icon: "classes", value: data.classes.length, label: t("statClasses") },
            { icon: "people", value: data.students, label: t("studentsTitle") },
            { icon: "alert", value: attentionCount(items), label: t("statWaiting") },
            { ring: chapters ? published / chapters : 0, value: `${published} / ${chapters}`, label: t("statUnits") },
          ]} />
        </div>
      </header>

      <div className="dash-grid">
        <section className="card" aria-labelledby="need-h">
          <h2 id="need-h">{t("needsAttention")}</h2>
          {items.length === 0 ? <p className="muted">{t("notificationsNone")}</p> : (
            <ul className="attention">
              {items.slice(0, 8).map((i) => (
                <li key={i.key}>
                  <Link href={i.href}><span className={`dot ${i.tone}`} aria-hidden="true" /><span><strong>{i.title}</strong><small>{i.detail}</small></span></Link>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="card" aria-labelledby="prog-h">
          <h2 id="prog-h">{t("publishProgress")}</h2>
          {data.classes.length === 0 ? <p className="muted">{t("classesEmpty")}</p> : (
            <ul className="progress-list">
              {data.classes.map((c) => (
                <li key={c.classCode} className={`tone-${classTone(c.grade)}`}>
                  <Link href={`/classes/${c.classCode}`}>{c.name}</Link>
                  <span className="muted">{t("publishedOf", { n: c.counts?.published ?? 0, total: c.counts?.chapters ?? 0 })}</span>
                  <span className="meter" aria-hidden="true"><span style={{ width: `${c.counts?.chapters ? (c.counts.published / c.counts.chapters) * 100 : 0}%` }} /></span>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="card" aria-labelledby="act-h">
          <h2 id="act-h">{t("recentActivity")}</h2>
          {data.activity.length === 0 ? <p className="muted">{t("activityNone")}</p> : (
            <ul className="activity">
              {data.activity.map((a, i) => (
                <li key={i}>
                  <span><strong>{a.userName}</strong> · {ACTIONS[a.action] ? t(ACTIONS[a.action]) : a.action.replaceAll("_", " ")}</span>
                  <small>
                    {[a.chapterId && (titles.get(`${a.classCode}/${a.chapterId}`) ?? a.chapterId), a.classCode && names.get(a.classCode)].filter(Boolean).join(" · ")}
                    {" · "}<time dateTime={a.at} title={fullDate(a.at)}>{relativeTime(a.at)}</time>
                  </small>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="card" aria-labelledby="ai-h">
          <h2 id="ai-h">{t("quotaTitle")}</h2>
          {!quota ? <p className="muted">{t("quotaUnavailable")}</p> : (
            <>
              <p className="big-number">{quota.requestsToday}{quota.estimatedDailyLimit ? <span className="muted"> / {quota.estimatedDailyLimit}</span> : null}</p>
              {quota.estimatedDailyLimit ? <span className="meter" aria-hidden="true"><span style={{ width: `${Math.min(100, (quota.requestsToday / quota.estimatedDailyLimit) * 100)}%` }} /></span> : null}
              <p className={quota.paused ? "notice" : "muted"}>{quota.paused ? t("boardQuotaPaused", { when: fmtWhen(quota.resumesAt) }) : t("quotaRunning")}</p>
            </>
          )}
        </section>
      </div>
    </div>
  );
}
