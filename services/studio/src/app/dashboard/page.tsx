"use client";

import Link from "next/link";
import { useEffect, useState, type CSSProperties } from "react";
import { t, type Key } from "@/i18n";
import { Loading, fmtWhen } from "@/components/common";
import { StatCards } from "@/components/StatCards";
import { fullDate, relativeTime } from "@/components/ui";
import { get } from "@/lib/web/api";
import { classTone } from "@/lib/web/classTheme";
import { useMe } from "@/lib/web/me";
import { attentionCount, attentionItems, useOverview, type AttentionKind } from "@/lib/web/overview";

type Quota = { requestsToday: number; estimatedDailyLimit?: number; paused: boolean; resumesAt?: string };

const ACTIONS: Record<string, Key> = {
  password_changed: "audit_password_changed", password_reset_requested: "audit_password_reset_requested", password_reset: "audit_password_reset",
  user_created: "audit_user_created", user_updated: "audit_user_updated", member_added: "audit_member_added", member_removed: "audit_member_removed",
  class_created: "audit_class_created", chapter_created: "audit_chapter_created", source_uploaded: "audit_source_uploaded", draft_generated: "audit_draft_generated",
  draft_saved: "audit_draft_saved", chapter_restarted: "audit_chapter_restarted", approved: "audit_approved", second_review: "audit_second_review", build_started: "audit_build_started",
  published: "audit_published", reply_sent: "audit_reply_sent",
};

/** The tag on an item that is waiting, and what its button says. */
const NEEDS: Record<AttentionKind, { tag: Key; action: Key }> = {
  questions: { tag: "tagUrgent", action: "actReply" },
  failed: { tag: "tagFailed", action: "actFix" },
  review: { tag: "tagReview", action: "actReview" },
  approved: { tag: "tagApproved", action: "actBuild" },
  built: { tag: "tagBuilt", action: "actPublish" },
  working: { tag: "tagWorking", action: "actWatch" },
  accounts: { tag: "tagVerify", action: "actVerify" },
  messages: { tag: "tagMessage", action: "actRead" },
};

const FILTERS = {
  all: null,
  chapters: ["chapter_created", "source_uploaded", "draft_generated", "draft_saved", "chapter_restarted"],
  publishing: ["approved", "second_review", "build_started", "published"],
  people: ["class_created", "member_added", "member_removed", "user_created", "user_updated", "reply_sent"],
} as const;
type Filter = keyof typeof FILTERS;
const FILTER_LABEL: Record<Filter, Key> = { all: "filterAllEvents", chapters: "filterChapterEvents", publishing: "filterPublishEvents", people: "filterPeopleEvents" };

const SHOWN = 5;

export default function Dashboard() {
  const me = useMe();
  const { data } = useOverview();
  const [quota, setQuota] = useState<Quota | null>(null);
  const [all, setAll] = useState(false);
  const [filter, setFilter] = useState<Filter>("all");
  useEffect(() => { get<Quota>("/v1/quota").then(setQuota).catch(() => setQuota(null)); }, []);

  if (!data) return <div className="page"><Loading /></div>;
  const items = attentionItems(data);
  const waiting = attentionCount(items);
  const published = data.classes.reduce((n, c) => n + (c.counts?.published ?? 0), 0);
  const chapters = data.classes.reduce((n, c) => n + (c.counts?.chapters ?? 0), 0);
  const names = new Map(data.classes.map((c) => [c.classCode, c.name]));
  const titles = new Map(data.chapters.map((c) => [`${c.classCode}/${c.chapterId}`, c.title]));
  const wanted: readonly string[] | null = FILTERS[filter];
  const activity = data.activity.filter((a) => !wanted || wanted.includes(a.action));

  return (
    <div className="page dash">
      <header className="page-head hero">
        <div>
          <h1>{t("dashboardTitle", { name: me?.name.split(" ")[0] ?? "" })} <span className="wave" aria-hidden="true">👋</span></h1>
          <p className="muted">{t("dashboardHelp")}</p>
        </div>
        <div className="hero-side">
          <StatCards label={t("summary")} stats={[
            { icon: "classes", value: data.classes.length, label: t("statClasses"), sub: t("statChaptersN", { n: chapters }) },
            { icon: "people", value: data.students, label: t("studentsTitle"), sub: data.newStudents ? t("statNewStudents", { n: data.newStudents }) : t("statInClasses") },
            { icon: "alert", value: waiting, label: t("statWaiting"), sub: waiting ? t("statNeedsReview") : t("statAllClear"), tone: waiting ? "warn" : undefined },
            { ring: chapters ? published / chapters : 0, value: `${published} / ${chapters}`, label: t("statUnits"), sub: t("statComplete", { n: chapters ? Math.round((published / chapters) * 100) : 0 }) },
          ]} />
        </div>
      </header>

      <div className="dash-columns">
        <section className="card" aria-labelledby="need-h">
          <div className="card-head">
            <h2 id="need-h">{t("needsAttention")} {items.length > 0 && <span className="chip">{t("itemsN", { n: items.length })}</span>}</h2>
            {items.length > SHOWN && <button type="button" className="link" aria-expanded={all} onClick={() => setAll(!all)}>{all ? t("showFewer") : t("viewAll")}</button>}
          </div>
          {items.length === 0 ? <p className="muted">{t("notificationsNone")}</p> : (
            <ul className="needs">
              {(all ? items : items.slice(0, SHOWN)).map((i, n) => (
                <li key={i.key} style={{ "--i": n } as CSSProperties}>
                  <div>
                    <strong>{i.title}</strong>
                    <small>{i.detail}</small>
                    <span className={`tag tag-${i.kind}`}>{t(NEEDS[i.kind].tag)}</span>
                  </div>
                  <Link className="btn small" href={i.href}>{t(NEEDS[i.kind].action)}<span className="sr-only">: {i.title}</span></Link>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="card" aria-labelledby="prog-h">
          <h2 id="prog-h">{t("publishProgress")}</h2>
          <p className="muted card-sub">{t("publishProgressHelp")}</p>
          {data.classes.length === 0 ? <p className="muted">{t("classesEmpty")}</p> : (
            <ul className="bars">
              {data.classes.map((c, n) => {
                const done = c.counts?.published ?? 0;
                const total = c.counts?.chapters ?? 0;
                const pct = total ? Math.round((done / total) * 100) : 0;
                return (
                  <li key={c.classCode} className={`tone-${classTone(c.grade)}${total > 0 && done === total ? " full" : ""}`} style={{ "--i": n } as CSSProperties}>
                    <div className="bars-head">
                      <Link href={`/classes/${c.classCode}`}>{c.name}</Link>
                      {total > 0 && done === total && <span className="tag tag-approved">{t("completed")}</span>}
                    </div>
                    <span className="bars-track" aria-hidden="true"><span style={{ width: `${pct}%` }} /></span>
                    <span className="bars-pct" aria-hidden="true">{pct}%</span>
                    <small>{t("publishedOf", { n: done, total })}</small>
                  </li>
                );
              })}
            </ul>
          )}
        </section>

        <section className="card" aria-labelledby="act-h">
          <div className="card-head">
            <h2 id="act-h">{t("recentActivity")}</h2>
            <select aria-label={t("filterEvents")} value={filter} onChange={(e) => setFilter(e.target.value as Filter)}>
              {(Object.keys(FILTERS) as Filter[]).map((f) => <option key={f} value={f}>{t(FILTER_LABEL[f])}</option>)}
            </select>
          </div>
          {activity.length === 0 ? <p className="muted">{t("activityNone")}</p> : (
            <ul className="timeline" key={filter} tabIndex={0} aria-labelledby="act-h">
              {activity.map((a, i) => (
                <li key={`${a.at}-${i}`} style={{ "--i": Math.min(i, 10) } as CSSProperties}>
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
      </div>

      <section className="card quota-card" aria-labelledby="ai-h">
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
  );
}
