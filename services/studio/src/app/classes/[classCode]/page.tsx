"use client";

import Link from "next/link";
import { use, useCallback, useEffect, useState } from "react";
import QRCode from "qrcode";
import { t, type Key } from "@/i18n";
import { ErrorAlert, Field, Loading, StatusChip, fmtWhen } from "@/components/common";
import { get, post } from "@/lib/web/api";
import type { ChapterProject, ChapterStatus, ClassView } from "@/lib/types";
import { classRoleOf, useMe } from "@/lib/web/me";

const LEARNER_ORIGIN = process.env.NEXT_PUBLIC_LEARNER_ORIGIN ?? "http://localhost:5105";

type Quota = { requestsToday: number; estimatedDailyLimit?: number; paused: boolean; resumesAt?: string };

/** The chapter pipeline board (plan 5.5): one column per stage, in the order a chapter moves through them. */
const STAGES = ["sources", "drafting", "review", "approved", "built", "published"] as const;
type Stage = (typeof STAGES)[number];
const STAGE_LABEL: Record<Stage, Parameters<typeof t>[0]> = {
  sources: "stageSources", drafting: "stageDrafting", review: "stageReview", approved: "stageApproved", built: "stageBuilt", published: "stagePublished",
};
function stageOf(c: ChapterProject): Stage {
  const s: ChapterStatus = c.status;
  if (s === "created" || s === "sources_added") return "sources";
  if (s === "drafting") return "drafting";
  if (s === "draft_ready" || s === "in_review") return "review";
  if (s === "approved") return "approved";
  if (s === "building" || s === "built") return "built";
  if (s === "published") return "published";
  return c.job?.kind === "build" ? "built" : c.draftRevision ? "review" : "drafting"; // failed: where it failed
}

function ChapterCard({ classCode, c }: { classCode: string; c: ChapterProject }) {
  const job = c.job;
  return (
    <li className="board-card">
      <Link href={`/classes/${classCode}/chapters/${c.chapterId}`}><strong>{c.title}</strong></Link>
      <p className="row fine"><StatusChip status={c.status} />{c.publishedVersion ? <span className="chip">{t("versionN", { v: c.publishedVersion })}</span> : null}</p>
      {job?.status === "running" && <p className="fine">{t("jobRunning", { stage: job.stage ? t(`stage_${job.stage}` as Key) : "", pct: job.percent ?? 0 })}</p>}
      {job?.status === "paused_quota" && <p className="fine chip warn">{t("jobPaused", { when: fmtWhen(job.resumesAt) })}</p>}
      {c.lock?.holderName && <p className="fine muted">{t("boardEditing", { name: c.lock.holderName })}</p>}
      {c.publishedVersion ? <Link className="fine" href={`/classes/${classCode}/chapters/${c.chapterId}/published`}>{t("seeNowLink")}<span className="sr-only"> {c.title}</span></Link> : null}
    </li>
  );
}

const slugify = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 64);

export default function ClassPage({ params }: { params: Promise<{ classCode: string }> }) {
  const { classCode } = use(params);
  const canChange = classRoleOf(useMe(), classCode) === "teacher";
  const [cls, setCls] = useState<ClassView | null>(null);
  const [chapters, setChapters] = useState<ChapterProject[] | null>(null);
  const [qr, setQr] = useState("");
  const [quota, setQuota] = useState<Quota | null>(null);
  const [error, setError] = useState<unknown>(null);
  const [adding, setAdding] = useState(false);
  const [form, setForm] = useState({ title: "", chapterId: "", restricted: false });

  const load = useCallback(async () => {
    try {
      setCls(await get<ClassView>(`/v1/classes/${classCode}`));
      setChapters(await get<ChapterProject[]>(`/v1/classes/${classCode}/chapters`));
    } catch (e) { setError(e); }
  }, [classCode]);
  // eslint-disable-next-line react-hooks/set-state-in-effect -- fetch on mount
  useEffect(() => { void load(); }, [load]);
  useEffect(() => { if (canChange) get<Quota>("/v1/quota").then(setQuota).catch(() => setQuota(null)); }, [canChange]);
  useEffect(() => {
    QRCode.toDataURL(LEARNER_ORIGIN, { margin: 1, width: 320 }).then(setQr).catch(() => setQr(""));
  }, [classCode]);

  async function add(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    try {
      await post(`/v1/classes/${classCode}/chapters`, {
        chapterId: form.chapterId,
        title: form.title,
        license: form.restricted ? { name: "NCERT or other restricted material", redistributable: false } : { name: "Teacher-authored", redistributable: true },
      });
      setForm({ title: "", chapterId: "", restricted: false });
      setAdding(false);
      await load();
    } catch (err) { setError(err); }
  }

  if (!cls) return <div className="page">{error ? <ErrorAlert error={error} /> : <Loading />}</div>;
  return (
    <div className="page">
      <p><Link href="/">{t("navClasses")}</Link></p>
      <h1>{cls.name}</h1>
      <p className="muted">{cls.subject}, grade {cls.grade}, <span lang={cls.language}>{cls.language}</span></p>
      <ErrorAlert error={error} />
      <section className="card row" aria-labelledby="code-h" style={{ gap: 24 }}>
        <div>
          <h2 id="code-h">{t("classCode")}</h2>
          <p className="code-big" aria-label={cls.classCode.split("").join(" ")}>{cls.classCode}</p>
          <p className="muted">{t("classCodeHelp")}</p>
          <div className="row">
            <Link className="btn" href={`/classes/${classCode}/members`}>{t("manageMembers")}</Link>
            <Link className="btn" href={`/classes/${classCode}/card`}>{t("cardLink")}</Link>
          </div>
        </div>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        {qr && <img className="qr" src={qr} alt={t("qrAlt")} />}
      </section>

      <div className="grid" style={{ marginBottom: 16 }}>
        <Link className="tile" href={`/classes/${classCode}/insights`}><strong>{t("insightsTile")}</strong><span className="muted">{t("insightsDesc")}</span></Link>
        <Link className="tile" href={`/classes/${classCode}/members`}><strong>{t("membersTitle")}</strong><span className="muted">{t("membersDesc")}</span></Link>
        <Link className="tile" href="/commons"><strong>{t("commonsTile")}</strong><span className="chip warn">{t("commonsDesc")}</span></Link>
      </div>

      <section aria-labelledby="ch-h">
        <div className="row" style={{ justifyContent: "space-between" }}>
          <h2 id="ch-h">{t("chapters")}</h2>
          {canChange && <button className="primary" onClick={() => setAdding(!adding)} aria-expanded={adding}>{t("addChapter")}</button>}
        </div>
        {adding && canChange && (
          <form className="card" onSubmit={add}>
            <Field id="tt" label={t("chapterTitle")}>
              <input id="tt" required value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value, chapterId: slugify(e.target.value) })} />
            </Field>
            <Field id="ti" label={t("chapterId")}>
              <input id="ti" required pattern="[a-z0-9]+(-[a-z0-9]+)*" value={form.chapterId} onChange={(e) => setForm({ ...form, chapterId: e.target.value })} />
            </Field>
            <fieldset className="field" style={{ border: 0, padding: 0 }}>
              <legend><strong>{t("licence")}</strong></legend>
              <label><input type="radio" name="lic" checked={!form.restricted} onChange={() => setForm({ ...form, restricted: false })} /> {t("licenceOwn")}</label>
              <label><input type="radio" name="lic" checked={form.restricted} onChange={() => setForm({ ...form, restricted: true })} /> {t("licenceRestricted")}</label>
            </fieldset>
            {form.restricted && <p className="notice" role="note">{t("licenceWarning")}</p>}
            <button className="primary">{t("addChapter")}</button>
          </form>
        )}
        {chapters === null ? <Loading /> : chapters.length === 0 ? <div className="card"><p>{t("chaptersEmpty")}</p></div> : (
          <>
            {quota && (
              <p className={quota.paused ? "notice" : "hint"} role="note">
                {quota.paused ? t("boardQuotaPaused", { when: fmtWhen(quota.resumesAt) }) : quota.estimatedDailyLimit ? t("quotaUsed", { n: quota.requestsToday, of: quota.estimatedDailyLimit }) : t("quotaUsedNoLimit", { n: quota.requestsToday })}
              </p>
            )}
            <div className="board">
              {STAGES.map((s) => {
                const list = chapters.filter((c) => stageOf(c) === s);
                return (
                  <section key={s} className="board-col" aria-labelledby={`st-${s}`}>
                    <h3 id={`st-${s}`}>{t(STAGE_LABEL[s])} <span className="muted">({list.length})</span></h3>
                    {list.length ? <ul className="plain board-list">{list.map((c) => <ChapterCard key={c.chapterId} classCode={classCode} c={c} />)}</ul> : <p className="fine muted">{t("boardEmpty")}</p>}
                  </section>
                );
              })}
            </div>
          </>
        )}
      </section>
    </div>
  );
}
