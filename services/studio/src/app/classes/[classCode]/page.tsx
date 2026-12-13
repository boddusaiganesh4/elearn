"use client";

import Link from "next/link";
import { use, useCallback, useEffect, useState } from "react";
import QRCode from "qrcode";
import { t, type Key } from "@/i18n";
import { canRestart, RestartChapter } from "@/components/RestartChapter";
import { ErrorAlert, Field, Loading, StatusChip, fmtWhen } from "@/components/common";
import { Breadcrumb, Modal, ToastProvider, useToast } from "@/components/ui";
import { get, messageOf, post } from "@/lib/web/api";
import { languageName } from "@/lib/languages";
import { Icon } from "@/components/icons";
import { clearPending, pendingTitle, readPending } from "@/lib/web/pendingLesson";
import { classTone, subjectIcon } from "@/lib/web/classTheme";
import type { ChapterProject, ChapterStatus, ClassView } from "@/lib/types";
import { classRoleOf, useMe } from "@/lib/web/me";
import { setQuery } from "@/lib/web/urlState";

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

function ChapterCard({ classCode, c, onRestarted }: { classCode: string; c: ChapterProject; onRestarted?: () => Promise<void> }) {
  const job = c.job;
  return (
    <li className="board-card">
      <Link href={`/classes/${classCode}/chapters/${c.chapterId}`}><strong>{c.title}</strong></Link>
      <p className="row fine">{!["approved", "built", "published"].includes(c.status) && <StatusChip status={c.status} />}{c.publishedVersion ? <span className="chip">{t("versionN", { v: c.publishedVersion })}</span> : null}</p>
      {job?.status === "running" && <p className="fine">{t("jobRunning", { stage: job.stage ? t(`stage_${job.stage}` as Key) : "", pct: job.percent ?? 0 })}</p>}
      {job?.status === "paused_quota" && <p className="fine chip warn">{t("jobPaused", { when: fmtWhen(job.resumesAt) })}</p>}
      {c.lock?.holderName && <p className="fine muted">{t("boardEditing", { name: c.lock.holderName })}</p>}
      {c.publishedVersion ? <Link className="fine" href={`/classes/${classCode}/chapters/${c.chapterId}/published`}>{t("seeNowLink")}<span className="sr-only"> {c.title}</span></Link> : null}
      {onRestarted && canRestart(c) && <p><RestartChapter classCode={classCode} chapter={c} className="small" onRestarted={onRestarted} /></p>}
    </li>
  );
}

const slugify = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 64);
/** A long column shows its first few chapters and a button for the rest, so the board stays one screen tall. */
const COLUMN_LIMIT = 5;

function BoardColumn({ classCode, stage, list, onRestarted }: { classCode: string; stage: Stage; list: ChapterProject[]; onRestarted?: () => Promise<void> }) {
  const [all, setAll] = useState(false);
  return (
    <section className={`board-col ${list.length ? "" : "is-empty"}`} aria-labelledby={`st-${stage}`}>
      <h3 id={`st-${stage}`}>{t(STAGE_LABEL[stage])} <span className="count">{list.length}</span></h3>
      {list.length ? <ul className="plain board-list">{(all ? list : list.slice(0, COLUMN_LIMIT)).map((c) => <ChapterCard key={c.chapterId} classCode={classCode} c={c} onRestarted={onRestarted} />)}</ul> : <p className="fine muted">{t("boardEmpty")}</p>}
      {list.length > COLUMN_LIMIT && (
        <button type="button" className="small ghost board-more" aria-expanded={all} onClick={() => setAll(!all)}>
          {all ? t("showFewer") : t("showAllN", { n: list.length })}<span className="sr-only"> {t(STAGE_LABEL[stage])}</span>
        </button>
      )}
    </section>
  );
}

function ShareCard({ cls }: { cls: ClassView }) {
  const toast = useToast();
  const [qr, setQr] = useState("");
  useEffect(() => {
    QRCode.toDataURL(LEARNER_ORIGIN, { margin: 1, width: 320 }).then(setQr).catch(() => setQr(""));
  }, []);
  const copy = (text: string) => void navigator.clipboard?.writeText(text).then(() => toast(t("copied")));
  return (
    <section className="card share-card" aria-labelledby="code-h">
      <div className="share-text">
        <h2 id="code-h">{t("shareTitle")}</h2>
        <p className="muted">{t("classCodeHelp")}</p>
        <dl className="share-list">
          <div>
            <dt>{t("classCode")}</dt>
            <dd><code className="share-code" aria-label={cls.classCode.split("").join(" ")}>{cls.classCode}</code>
              <button type="button" className="small" onClick={() => copy(cls.classCode)}>{t("copy")}<span className="sr-only"> {t("classCode")}</span></button></dd>
          </div>
          <div>
            <dt>{t("learnerApp")}</dt>
            <dd><a href={LEARNER_ORIGIN} target="_blank" rel="noreferrer">{LEARNER_ORIGIN.replace(/^https?:\/\//, "")}</a>
              <button type="button" className="small" onClick={() => copy(LEARNER_ORIGIN)}>{t("copy")}<span className="sr-only"> {t("learnerApp")}</span></button></dd>
          </div>
        </dl>
        <Link className="btn" href={`/classes/${cls.classCode}/card`}>{t("cardLink")}</Link>
      </div>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      {qr && <img className="qr" src={qr} alt={t("qrAlt")} />}
    </section>
  );
}

function AddChapterDialog({ classCode, onClose, onAdded }: { classCode: string; onClose: () => void; onAdded: (title: string) => void }) {
  const [form, setForm] = useState({ title: "", chapterId: "", restricted: false });
  const [error, setError] = useState<unknown>(null);
  const [busy, setBusy] = useState(false);
  const [fileWaiting, setFileWaiting] = useState(false);

  // A lesson started on the home page fills in the title; its file is offered on the chapter's upload step.
  useEffect(() => {
    void readPending().then((p) => {
      const title = p ? pendingTitle(p) : "";
      if (!p || !title) return;
      setFileWaiting(!!p.file);
      setForm((f) => (f.title ? f : { ...f, title, chapterId: slugify(title) }));
    });
  }, []);

  async function add(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await post(`/v1/classes/${classCode}/chapters`, {
        chapterId: form.chapterId,
        title: form.title,
        license: form.restricted ? { name: "NCERT or other restricted material", redistributable: false } : { name: "Teacher-authored", redistributable: true },
      });
      if (!fileWaiting) void clearPending();
      onAdded(form.title);
    } catch (err) {
      setError(err);
      setBusy(false);
    }
  }

  return (
    <Modal open size="md" busy={busy} onClose={onClose} title={t("addChapter")} description={t("addChapterHelp")}
      footer={
        <>
          <button type="button" onClick={onClose} disabled={busy}>{t("cancel")}</button>
          <button type="submit" form="add-chapter" className="primary" disabled={busy || !form.title.trim() || !form.chapterId}>{busy ? t("working") : t("addChapter")}</button>
        </>
      }>
      <form id="add-chapter" className="stack" onSubmit={(e) => void add(e)}>
        {error ? <p className="notice bad" role="alert">{messageOf(error)}</p> : null}
        <Field id="tt" label={t("chapterTitle")}>
          <input id="tt" required maxLength={200} value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value, chapterId: slugify(e.target.value) })} />
        </Field>
        <Field id="ti" label={t("chapterId")}>
          <input id="ti" required pattern="[a-z0-9]+(-[a-z0-9]+)*" value={form.chapterId} onChange={(e) => setForm({ ...form, chapterId: e.target.value })} />
        </Field>
        <fieldset className="field" style={{ border: 0, padding: 0 }}>
          <legend><strong>{t("licence")}</strong></legend>
          <label className="check"><input type="radio" name="lic" checked={!form.restricted} onChange={() => setForm({ ...form, restricted: false })} /> {t("licenceOwn")}</label>
          <label className="check"><input type="radio" name="lic" checked={form.restricted} onChange={() => setForm({ ...form, restricted: true })} /> {t("licenceRestricted")}</label>
        </fieldset>
        {form.restricted && <p className="notice" role="note">{t("licenceWarning")}</p>}
      </form>
    </Modal>
  );
}

export default function ClassPage({ params }: { params: Promise<{ classCode: string }> }) {
  const { classCode } = use(params);
  return <ToastProvider><ClassHome classCode={classCode} /></ToastProvider>;
}

function ClassHome({ classCode }: { classCode: string }) {
  const toast = useToast();
  const canChange = classRoleOf(useMe(), classCode) === "teacher";
  const [cls, setCls] = useState<ClassView | null>(null);
  const [chapters, setChapters] = useState<ChapterProject[] | null>(null);
  const [students, setStudents] = useState<number | null>(null);
  const [waiting, setWaiting] = useState<number | null>(null);
  const [quota, setQuota] = useState<Quota | null>(null);
  const [error, setError] = useState<unknown>(null);
  const [adding, setAdding] = useState(false);
  // "Add chapter" on the classes list lands here with ?add=1.
  useEffect(() => {
    if (!new URLSearchParams(window.location.search).has("add")) return;
    // eslint-disable-next-line react-hooks/set-state-in-effect -- read the query once on mount
    setAdding(true);
    setQuery({ add: null });
  }, []);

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
    get<{ role: string }[]>(`/v1/classes/${classCode}/members`).then((m) => setStudents(m.filter((x) => x.role === "student").length)).catch(() => setStudents(null));
  }, [classCode]);

  useEffect(() => {
    get<{ escalatedQuestions: { replied?: boolean }[] }>(`/v1/classes/${classCode}/insights`).then((i) => setWaiting(i.escalatedQuestions.filter((q) => !q.replied).length)).catch(() => setWaiting(null));
  }, [classCode]);

  if (!cls) return <div className="page">{error ? <ErrorAlert error={error} /> : <Loading />}</div>;
  const published = chapters?.filter((c) => c.publishedVersion).length ?? 0;
  return (
    <div className="page">
      <Breadcrumb items={[{ href: "/", label: t("navClasses") }, { label: cls.name }]} />
      <header className={`page-head class-head tone-${classTone(cls.grade)}`}>
        <span className="class-head-icon" aria-hidden="true"><Icon name={subjectIcon(cls.subject)} size={30} /></span>
        <div>
          <h1>{cls.name}</h1>
          <p className="row fine">
            <span className="chip">{cls.subject}</span>
            <span className="chip">{t("gradeN", { n: cls.grade })}</span>
            <span className="chip">{languageName(cls.language)}</span>
            {cls.teacherName && <span className="muted">{cls.teacherName}</span>}
          </p>
        </div>
      </header>
      <ErrorAlert error={error} />

      <ul className="nav-cards">
        <li><Link className="tile" href={`/classes/${classCode}/members`}>
          <span className="tile-top"><span className="stat-icon" aria-hidden="true"><Icon name="people" size={22} /></span><span className="stat-n">{students ?? "–"}</span></span><strong>{t("membersTitle")}</strong><span className="muted">{t("membersTileDesc")}</span>
        </Link></li>
        <li><Link className="tile" href={`/classes/${classCode}/insights`}>
          <span className="tile-top"><span className="stat-icon" aria-hidden="true"><Icon name="analytics" size={22} /></span><span className="stat-n">{waiting ?? "–"}</span></span><strong>{t("insightsTile")}</strong><span className="muted">{t("insightsTileDesc")}</span>
        </Link></li>
        <li><Link className="tile" href="/commons">
          <span className="tile-top"><span className="stat-icon" aria-hidden="true"><Icon name="glossary" size={22} /></span><span className="chip warn">{t("commonsDesc")}</span></span><strong>{t("commonsTile")}</strong><span className="muted">{t("commonsTileDesc")}</span>
        </Link></li>
      </ul>

      <section aria-labelledby="ch-h" className="chapters-section">
        <div className="row" style={{ justifyContent: "space-between" }}>
          <h2 id="ch-h">{t("chapters")} {chapters && chapters.length > 0 && <span className="muted fine">{t("publishedOf", { n: published, total: chapters.length })}</span>}</h2>
          {canChange && <button type="button" className="primary" onClick={() => setAdding(true)}><span aria-hidden="true">＋</span> {t("addChapter")}</button>}
        </div>
        {chapters === null ? <Loading /> : chapters.length === 0 ? <div className="card empty-state"><p>{t("chaptersEmpty")}</p></div> : (
          <>
            {quota && (
              <p className={quota.paused ? "notice" : "hint"} role="note">
                {quota.paused ? t("boardQuotaPaused", { when: fmtWhen(quota.resumesAt) }) : quota.estimatedDailyLimit ? t("quotaUsed", { n: quota.requestsToday, of: quota.estimatedDailyLimit }) : t("quotaUsedNoLimit", { n: quota.requestsToday })}
              </p>
            )}
            <div className="board">
              {STAGES.map((s) => <BoardColumn key={s} classCode={classCode} stage={s} list={chapters.filter((c) => stageOf(c) === s)} onRestarted={canChange ? load : undefined} />)}
            </div>
          </>
        )}
      </section>

      <ShareCard cls={cls} />

      {adding && canChange && (
        <AddChapterDialog classCode={classCode} onClose={() => setAdding(false)} onAdded={(title) => { setAdding(false); toast(t("chapterAdded", { title })); void load(); }} />
      )}
    </div>
  );
}
