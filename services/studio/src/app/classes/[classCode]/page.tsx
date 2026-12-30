"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, use, useCallback, useEffect, useState } from "react";
import QRCode from "qrcode";
import { t, type Key } from "@/i18n";
import { canRestart, RestartChapter } from "@/components/RestartChapter";
import { canDelete, DeleteChapter } from "@/components/DeleteChapter";
import { DeleteClass } from "@/components/DeleteClass";
import { Delivery } from "@/components/PublishStep";
import { Textbooks } from "@/components/Textbooks";
import { allCovers, Art, coverFrom, coverVars, groupOf, SETS, subjectCover, Swatch } from "@/components/flow/Cover";
import { PageProblem } from "@/components/Blank";
import { ErrorAlert, Field, Loading, StatusChip, fmtWhen } from "@/components/common";
import { Breadcrumb, Modal, relativeTime, Tabs, ToastProvider, useToast } from "@/components/ui";
import { chapterPath, get, messageOf, post } from "@/lib/web/api";
import { languageName } from "@/lib/languages";
import { Icon } from "@/components/icons";
import { clearPending, pendingTitle, readPending } from "@/lib/web/pendingLesson";
import { subjectIcon } from "@/lib/web/classTheme";
import { sectionKey } from "@/lib/sections";
import { classCrumbs, groupHref } from "@/lib/web/groups";
import type { ChapterProject, ChapterStatus, ClassView, Insights, SourceView, Textbook } from "@/lib/types";
import { classRoleOf, useMe } from "@/lib/web/me";
import { setQuery, useUrlParam } from "@/lib/web/urlState";
import "../class.css";
import "../flow.css";
import "../../classes.css";

const LEARNER_ORIGIN = process.env.NEXT_PUBLIC_LEARNER_ORIGIN ?? "http://localhost:5105";

type Quota = { paused: boolean; resumesAt?: string };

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

type CardProps = { classCode: string; subject: string; books?: Textbook[]; c: ChapterProject; onRestarted?: () => Promise<void>; onDeleted?: (title: string) => Promise<void> };

function ChapterCard({ classCode, subject, books, c, onRestarted, onDeleted }: CardProps) {
  const job = c.job;
  const book = books?.find((b) => b.id === c.textbook?.id);
  return (
    <li className="board-card">
      <Link className="board-title" href={`/classes/${classCode}/chapters/${c.chapterId}`}><strong>{c.title}</strong></Link>
      <p className="row fine">{!["approved", "built", "published"].includes(c.status) && <StatusChip status={c.status} />}{c.publishedVersion ? <span className="chip">{t("versionN", { v: c.publishedVersion })}</span> : null}</p>
      {job?.status === "running" && <p className="fine">{t("jobRunning", { stage: job.stage ? t(`stage_${job.stage}` as Key) : "", pct: job.percent ?? 0 })}</p>}
      {job?.status === "paused_quota" && <p className="fine chip warn">{t("jobPaused", { when: fmtWhen(job.resumesAt) })}</p>}
      {c.lock?.holderName && <p className="fine muted">{t("boardEditing", { name: c.lock.holderName })}</p>}
      {c.delivery && <Delivery {...c.delivery} />}
      {c.linkedFrom && <p className="fine"><Link href={`/classes/${c.linkedFrom.classCode}/chapters/${c.chapterId}`}>{t("copyFrom", { name: c.linkedFrom.name ?? t("copyOther") })}</Link></p>}
      {c.publishedVersion && !c.linkedFrom ? <Link className="fine" href={`/classes/${classCode}/chapters/${c.chapterId}/published`}>{t("seeNowLink")}<span className="sr-only"> {c.title}</span></Link> : null}
      {onRestarted && canRestart(c) && <p><RestartChapter classCode={classCode} chapter={c} className="small" onRestarted={onRestarted} /></p>}
      {onDeleted && canDelete(c) && <p><DeleteChapter classCode={classCode} chapter={c} className="small" onDeleted={onDeleted} /></p>}
      {book && c.textbook ? <p className="fine muted">{t("textbookChapterN", { book: book.title, n: c.textbook.number })}</p>
        : c.number ? <p className="fine muted">{t("chapterNumbered", { subject, n: c.number })}</p> : null}
      {c.sourceIds.length > 0 && <p className="fine"><Link href={`/classes/${classCode}/chapters/${c.chapterId}?view=source`}><Icon name="pdf" size={14} /> {t("viewSource")}<span className="sr-only"> {c.title}</span></Link></p>}
    </li>
  );
}

const slugify = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 64);
const SOURCE_KIND: Record<NonNullable<SourceView["kind"]>, Key> = { pdf: "sourcePdf", txt: "sourceTxt", png: "sourceImage", jpg: "sourceImage" };

/** In the Sources column: the file a chapter is drafted from (the latest one), whatever stage the chapter is at now. */
function SourceCard({ classCode, c, onDeleted }: CardProps) {
  const latest = c.sourceIds.at(-1);
  const [file, setFile] = useState<SourceView | null>(null);
  useEffect(() => {
    if (!latest) return;
    get<SourceView[]>(`${chapterPath(classCode, c.chapterId)}/sources`).then((list) => setFile(list.find((s) => s.latest) ?? null)).catch(() => setFile(null));
  }, [classCode, c.chapterId, latest]);
  const href = `/classes/${classCode}/chapters/${c.chapterId}`;
  return (
    <li className="board-card source-card">
      <p className={`source-name${file?.kind === "pdf" ? " is-pdf" : ""}`}><Icon name={file?.kind === "pdf" ? "pdf" : "file"} size={22} /><strong title={c.title}>{c.title}</strong></p>
      <p className="fine muted">{!latest ? t("sourceNoFile") : !file ? t("loading") : file.kind ? t(SOURCE_KIND[file.kind]) : t("sourceStored")}</p>
      <p className="source-foot">
        {file?.kind ? <span className="chip ok"><Icon name="tick" size={14} /> {t("sourceProcessed")}</span> : <StatusChip status={c.status} />}
        <Link href={file?.kind && file.kind !== "txt" ? `${href}?view=source` : href}>{t("viewSource")}<span className="sr-only"> {c.title}</span></Link>
      </p>
      {onDeleted && canDelete(c) && <p><DeleteChapter classCode={classCode} chapter={c} className="small" onDeleted={onDeleted} /></p>}
    </li>
  );
}

/** A long column shows its first few chapters and a button for the rest, so the board stays one screen tall. */
const COLUMN_LIMIT = 5;

function BoardColumn({ classCode, subject, books, stage, list, onRestarted, onDeleted }: { classCode: string; subject: string; books: Textbook[]; stage: Stage; list: ChapterProject[]; onRestarted?: () => Promise<void>; onDeleted?: (title: string) => Promise<void> }) {
  const Card = stage === "sources" ? SourceCard : ChapterCard;
  const [all, setAll] = useState(false);
  return (
    <section className={`board-col ${list.length ? "" : "is-empty"}`} aria-labelledby={`st-${stage}`}>
      <h3 id={`st-${stage}`}>{t(STAGE_LABEL[stage])} <span className="count">{list.length}</span></h3>
      {list.length ? <ul className="plain board-list">{(all ? list : list.slice(0, COLUMN_LIMIT)).map((c) => <Card key={c.chapterId} classCode={classCode} subject={subject} books={books} c={c} onRestarted={onRestarted} onDeleted={onDeleted} />)}</ul> : <p className="fine muted">{t("boardEmpty")}</p>}
      {list.length > COLUMN_LIMIT && (
        <button type="button" className="small ghost board-more" aria-expanded={all} onClick={() => setAll(!all)}>
          {all ? t("showFewer") : t("showAllN", { n: list.length })}<span className="sr-only"> {t(STAGE_LABEL[stage])}</span>
        </button>
      )}
    </section>
  );
}

function ShareCard({ cls, group }: { cls: ClassView; group?: string }) {
  const toast = useToast();
  const [qr, setQr] = useState("");
  const app = LEARNER_ORIGIN.replace(/^https?:\/\//, "");
  useEffect(() => {
    QRCode.toDataURL(LEARNER_ORIGIN, { margin: 1, width: 320 }).then(setQr).catch(() => setQr(""));
  }, []);
  const copy = (text: string) => void navigator.clipboard?.writeText(text).then(() => toast(t("copied")));
  return (
    <section className="card share-card" aria-labelledby="code-h">
      <div className="share-text">
        <h2 id="code-h">{t("shareTitle")}</h2>
        <p className="muted">{group ? t("classCodeHelpSubject", { subject: cls.subject, name: group }) : t("classCodeHelp")}</p>
        <dl className="share-list">
          <div>
            <dt>{t("classCode")}</dt>
            <dd><code className="sj-code" aria-label={cls.classCode.split("").join(" ")}>{cls.classCode.split("").map((x, k) => <b key={k}>{x}</b>)}</code>
              <button type="button" className="small" onClick={() => copy(cls.classCode)}>{t("copy")}<span className="sr-only"> {t("classCode")}</span></button></dd>
          </div>
          <div>
            <dt>{t("learnerApp")}</dt>
            <dd><a href={LEARNER_ORIGIN} target="_blank" rel="noreferrer">{app}</a>
              <button type="button" className="small" onClick={() => copy(LEARNER_ORIGIN)}>{t("copy")}<span className="sr-only"> {t("learnerApp")}</span></button></dd>
          </div>
        </dl>
        <Link className="btn" href={`/classes/${cls.classCode}/card`}><Icon name="printer" size={18} /> {t("cardLink")}</Link>
      </div>
      {qr && (
        <figure className="qr-box">
          <figcaption>{t("scanOpen")}</figcaption>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={qr} alt={t("qrAlt")} />
          <a className="qr-save" href={qr} download={`elearn-${cls.classCode}-qr.png`} aria-label={t("downloadQr")} title={t("downloadQr")}><Icon name="download" size={20} /></a>
        </figure>
      )}
    </section>
  );
}

/** A chapter that has been added, wearing its cover. One without a file yet has none. */
function ShelfCard({ classCode, c, onRestarted, onDeleted }: { classCode: string; c: ChapterProject; onRestarted?: () => Promise<void>; onDeleted?: (title: string) => Promise<void> }) {
  const cover = coverFrom(c.cover);
  const number = c.textbook?.number ?? c.number;
  const href = `/classes/${classCode}/chapters/${c.chapterId}`;
  const job = c.job;
  return (
    <li className={`fl-book${cover ? "" : " empty"}`} style={cover ? coverVars(cover) : undefined}>
      <Link className="fl-book-art" href={href} tabIndex={-1} aria-hidden="true">{cover ? <Art name={cover.art} /> : <Icon name="upload" size={34} />}</Link>
      {number ? <small>{t("flChapterN", { n: number })}</small> : null}
      <Link className="fl-book-title" href={href}><b>{c.title}</b></Link>
      <p className="fl-book-state"><StatusChip status={c.status} />{c.publishedVersion ? <span className="chip">{t("versionN", { v: c.publishedVersion })}</span> : null}</p>
      {job?.status === "running" && <p className="fine">{t("jobRunning", { stage: job.stage ? t(`stage_${job.stage}` as Key) : "", pct: job.percent ?? 0 })}</p>}
      {job?.status === "paused_quota" && <p className="fine chip warn">{t("jobPaused", { when: fmtWhen(job.resumesAt) })}</p>}
      {c.lock?.holderName && <p className="fine muted">{t("boardEditing", { name: c.lock.holderName })}</p>}
      {c.delivery && <Delivery {...c.delivery} />}
      {c.linkedFrom && <p className="fine"><Link href={`/classes/${c.linkedFrom.classCode}/chapters/${c.chapterId}`}>{t("copyFrom", { name: c.linkedFrom.name ?? t("copyOther") })}</Link></p>}
      <div className="fl-book-more">
        {c.publishedVersion && !c.linkedFrom ? <Link href={`${href}/published`}>{t("seeNowLink")}<span className="sr-only"> {c.title}</span></Link> : null}
        {c.sourceIds.length > 0 && <Link href={`${href}?view=source`}><Icon name="pdf" size={14} />{t("viewSource")}<span className="sr-only"> {c.title}</span></Link>}
        {onRestarted && canRestart(c) && <RestartChapter classCode={classCode} chapter={c} className="small" onRestarted={onRestarted} />}
        {onDeleted && canDelete(c) && <DeleteChapter classCode={classCode} chapter={c} className="small" onDeleted={onDeleted} />}
      </div>
      <Link className="btn fl-soft fl-book-open" href={href}>{cover ? t("openWord") : t("flAddFile")}<span className="sr-only"> {c.title}</span></Link>
    </li>
  );
}

function AddChapterDialog({ classCode, subject, books, chapters, onClose, onAdded }: { classCode: string; subject: string; books: Textbook[]; chapters: ChapterProject[]; onClose: () => void; onAdded: (chapterId: string) => void }) {
  // Textbook chapters nobody has added yet.
  const open = books.flatMap((b) => b.chapters.filter((line) => !chapters.some((c) => c.textbook?.id === b.id && c.textbook.number === line.number))
    .map((line) => ({ key: `${b.id}/${line.number}`, place: { id: b.id, number: line.number }, title: line.title, book: b.title })));
  const [placeKey, setPlaceKey] = useState("");
  const [form, setForm] = useState({ title: "", chapterId: "", restricted: false });
  const [error, setError] = useState<unknown>(null);
  const [busy, setBusy] = useState(false);
  const [fileWaiting, setFileWaiting] = useState(false);
  const group = groupOf(subject);
  const fan = [0, 1, 2].map((i) => coverFrom(`${group}/${SETS[group].art[i]}/${i}`) ?? coverFrom(allCovers(group)[i])!);

  // A lesson started on the home page fills in the title; its file is offered on the chapter's upload step.
  useEffect(() => {
    void readPending().then((p) => {
      const title = p ? pendingTitle(p) : "";
      if (!p || !title) return;
      setFileWaiting(!!p.file);
      setForm((f) => (f.title ? f : { ...f, title, chapterId: slugify(title) }));
    });
  }, []);

  function choose(key: string) {
    setPlaceKey(key);
    const o = open.find((x) => x.key === key);
    setForm((f) => ({ ...f, title: o?.title ?? "", chapterId: o ? slugify(o.title) : "" }));
  }

  async function add(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await post(`/v1/classes/${classCode}/chapters`, {
        chapterId: form.chapterId,
        title: form.title,
        license: form.restricted ? { name: "NCERT or other restricted material", redistributable: false } : { name: "Teacher-authored", redistributable: true },
        ...(placeKey ? { textbook: open.find((o) => o.key === placeKey)?.place } : {}),
      });
      if (!fileWaiting) void clearPending();
      onAdded(form.chapterId);
    } catch (err) {
      setError(err);
      setBusy(false);
    }
  }

  return (
    <Modal open size="lg" busy={busy} onClose={onClose} title={t("addChapter")} description={t("addChapterHelp")}
      footer={
        <>
          <button type="button" onClick={onClose} disabled={busy}>{t("cancel")}</button>
          <button type="submit" form="add-chapter" className="primary" disabled={busy || !form.title.trim() || !form.chapterId}>{busy ? t("working") : t("addChapter")}</button>
        </>
      }>
      <div className="fl-add">
        <aside style={coverVars(subjectCover(subject))}>
          <div className="fl-cover-fan" aria-hidden="true">{fan.map((c) => <Swatch key={c.id} cover={c} />)}</div>
          <p>{t("flCoverLater", { subject })}</p>
          <ol><li>{t("flStepFile")}</li><li>{t("flStepDraft")}</li><li>{t("flStepCheck")}</li><li>{t("flStepShare")}</li></ol>
        </aside>
        <form id="add-chapter" className="stack" onSubmit={(e) => void add(e)}>
          {error ? <p className="notice bad" role="alert">{messageOf(error)}</p> : null}
          {open.length > 0 && (
            <Field id="tp" label={t("chapterOfTextbook")} hint={t("chapterOfTextbookHelp")}>
              <select id="tp" value={placeKey} onChange={(e) => choose(e.target.value)}>
                <option value="">{t("chapterOwn")}</option>
                {open.map((o) => <option key={o.key} value={o.key}>{t("chapterOption", { n: o.place.number, title: o.title, book: o.book })}</option>)}
              </select>
            </Field>
          )}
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
        </form>
      </div>
    </Modal>
  );
}

export default function ClassPage({ params }: { params: Promise<{ classCode: string }> }) {
  const { classCode } = use(params);
  // "Add a chapter" in the side bar arrives as ?add=1, which needs a Suspense boundary to read.
  return <Suspense fallback={<div className="page"><Loading /></div>}><ToastProvider><ClassHome classCode={classCode} /></ToastProvider></Suspense>;
}

const SUBJECT_TABS = ["chapters", "questions", "invite"] as const;

function ClassHome({ classCode }: { classCode: string }) {
  const toast = useToast();
  const router = useRouter();
  const canChange = classRoleOf(useMe(), classCode) === "teacher";
  const [cls, setCls] = useState<ClassView | null>(null);
  const [chapters, setChapters] = useState<ChapterProject[] | null>(null);
  const [students, setStudents] = useState<string[] | null>(null);
  const [questions, setQuestions] = useState<Insights["escalatedQuestions"] | null>(null);
  const [tab, setTab] = useUrlParam("tab", SUBJECT_TABS, "chapters");
  const [quota, setQuota] = useState<Quota | null>(null);
  const [error, setError] = useState<unknown>(null);
  const [adding, setAdding] = useState(false);
  const askedToAdd = useSearchParams().get("add") === "1";
  const [shelving, setShelving] = useState(false);
  const [books, setBooks] = useState<Textbook[]>([]);
  const [all, setAll] = useState<ClassView[]>([]);
  const [view, setView] = useState<"shelf" | "board">("shelf");
  const showView = (v: "shelf" | "board") => { setView(v); setQuery({ view: v === "board" ? v : null }); };
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- read the query once on mount
    if (new URLSearchParams(window.location.search).get("view") === "board") setView("board");
  }, []);

  const load = useCallback(async () => {
    try {
      setAll(await get<ClassView[]>("/v1/classes").catch(() => []));
      setCls(await get<ClassView>(`/v1/classes/${classCode}`));
      setChapters(await get<ChapterProject[]>(`/v1/classes/${classCode}/chapters`));
      setBooks(await get<Textbook[]>(`/v1/classes/${classCode}/textbooks`));
    } catch (e) { setError(e); }
  }, [classCode]);
  // eslint-disable-next-line react-hooks/set-state-in-effect -- fetch on mount
  useEffect(() => { void load(); }, [load]);
  useEffect(() => { if (canChange) get<Quota>("/v1/quota").then(setQuota).catch(() => setQuota(null)); }, [canChange]);
  useEffect(() => {
    get<{ role: string; name: string }[]>(`/v1/classes/${classCode}/members`).then((m) => setStudents(m.filter((x) => x.role === "student").map((x) => x.name))).catch(() => setStudents(null));
  }, [classCode]);

  useEffect(() => {
    get<Insights>(`/v1/classes/${classCode}/insights`).then((i) => setQuestions(i.escalatedQuestions.filter((q) => !q.replied))).catch(() => setQuestions(null));
  }, [classCode]);

  const chapterDeleted = async (title: string) => { toast(t("chapterDeleted", { title })); await load(); };

  if (!cls) return error ? <PageProblem error={error} /> : <div className="page"><Loading /></div>;
  // Only the chapters that have been added: a textbook's list is used to place them, never to fill the page.
  const added = [...(chapters ?? [])].sort((x, y) => (x.textbook?.number ?? x.number ?? Infinity) - (y.textbook?.number ?? y.number ?? Infinity));
  const published = added.filter((c) => c.publishedVersion).length;
  // A subject of a grade and section is shown inside that class, with the other subjects one click away.
  const section = cls.section?.trim();
  const group = section ? t("classGroupName", { n: cls.grade, section }) : undefined;
  const siblings = section ? all.filter((c) => sectionKey(c) === sectionKey(cls)).sort((a, b) => a.subject.localeCompare(b.subject)) : [];
  const groupPage = section ? groupHref({ key: sectionKey(cls), section }) : "/";
  const crumbs = classCrumbs(cls, classCode);
  // A chapter sits in exactly one column and moves along with its stage: its file shows under Sources only until drafting starts.
  const inColumn = (s: Stage) => added.filter((c) => stageOf(c) === s);
  const cover = subjectCover(cls.subject);
  const drawings = SETS[groupOf(cls.subject)].art;
  const addButton = canChange && <button type="button" className="primary fl-big fl-shine" onClick={() => setAdding(true)}><Icon name="plus" size={18} /> {t("addChapter")}</button>;
  return (
    <div className="fl fl-shelf-page">
      <header className="fl-hero fl-class-hero" style={coverVars(cover)}>
        <Art name={drawings[0]} className="fl-hero-art a1" />
        <Art name={drawings[2]} className="fl-hero-art a2" />
        <Breadcrumb items={[...crumbs.slice(0, -1), { label: crumbs[crumbs.length - 1].label }]} />
        {siblings.length > 1 && (
          <nav className="fl-subjects" aria-label={t("subjectsOfName", { name: group! })}>
            {siblings.map((c) => (
              <Link key={c.classCode} href={`/classes/${c.classCode}`} aria-current={c.classCode === classCode ? "page" : undefined}>
                <Icon name={subjectIcon(c.subject)} size={15} />{c.subject}
              </Link>
            ))}
          </nav>
        )}
        <h1>{section ? cls.subject : cls.name}</h1>
        <p className="fl-sub">
          {group ? <Link href={groupPage}>{group}</Link> : <>{cls.subject} · {t("gradeN", { n: cls.grade })}</>}
          {" · "}{languageName(cls.language)}{cls.teacherName ? ` · ${t("instructorN", { name: cls.teacherName })}` : ""}{" · "}{t("activeClass")}
        </p>
        <ul className="fl-stats">
          <li><Link href={`/classes/${classCode}/members`}><Icon name="people" size={18} /><b>{students?.length ?? "–"}</b>{t(students?.length === 1 ? "flStudentWord" : "flStudentsWord")}</Link></li>
          <li><Link href={`/classes/${classCode}/insights`}><Icon name="trend" size={18} />{t("insightsTitle")}</Link></li>
          <li><button type="button" onClick={() => setTab("invite")}><Icon name="card" size={18} />{t("codeShort")}<b>{cls.classCode}</b></button></li>
          <li><Link href="/commons"><Icon name="glossary" size={18} />{t("commonsTile")}</Link></li>
        </ul>
      </header>

      <div className="fl-flow fl-wide">
        <ErrorAlert error={error} />
        <Tabs label={section ? cls.subject : cls.name} idBase="sj" value={tab} onChange={setTab} tabs={[
          { id: "chapters" as const, label: t("chapters"), count: added.length },
          { id: "questions" as const, label: t("questionsTab"), ...(questions?.length ? { count: questions.length } : {}) },
          { id: "invite" as const, label: t("inviteTitle") },
        ]} />
        <div role="tabpanel" id="sj-panel" aria-labelledby={`sj-tab-${tab}`} className="sj-panel">
        {tab === "questions" && (questions === null ? <Loading /> : questions.length === 0 ? (
          <div className="a-card a-empty"><Art name="lotus" /><h3>{t("noQuestionsTitle")}</h3><p>{t("noQuestionsHelp")}</p></div>
        ) : (
          <ul className="sj-questions">
            {questions.map((q) => (
              <li key={q.eventId} className="a-card">
                <span className="a-ic" aria-hidden="true"><Icon name="chat" size={22} /></span>
                <div>
                  <p lang={cls.language}>{q.questionText}</p>
                  <small>{[added.find((c) => c.chapterId === q.chapterId)?.title, relativeTime(q.occurredAt)].filter(Boolean).join(" · ")}</small>
                </div>
                <Link className="btn a-soft" href={`/messages?class=${classCode}&question=${q.eventId}`}>{t("actReply")}<span className="sr-only">: {q.questionText}</span><Icon name="arrow" size={16} /></Link>
              </li>
            ))}
          </ul>
        ))}
        {tab === "invite" && <ShareCard cls={cls} group={group} />}
        {tab === "chapters" && (
        <section aria-labelledby="ch-h" className="chapters-section">
          <div className="chapters-head">
            <h2 id="ch-h">{t("chapters")} {added.length > 0 && <span className="chip">{t("publishedOf", { n: published, total: added.length })}</span>}</h2>
            <div className="chapters-tools">
              {added.length > 0 && (
                <div className="view-toggle seg" role="group" aria-label={t("chaptersView")}>
                  <button type="button" aria-pressed={view === "shelf"} onClick={() => showView("shelf")}>{t("viewCovers")}</button>
                  <button type="button" aria-pressed={view === "board"} onClick={() => showView("board")}>{t("viewBoard")}</button>
                </div>
              )}
              {canChange && <button type="button" onClick={() => setShelving(true)}><Icon name="glossary" size={17} />{t("flTextbooks")}</button>}
              {addButton}
            </div>
          </div>
          {quota?.paused && <p className="notice" role="note">{t("boardQuotaPaused", { when: fmtWhen(quota.resumesAt) })}</p>}
          {chapters === null ? <Loading /> : added.length === 0 ? (
            <div className="fl-nothing">
              <Art name={drawings[0]} className="fl-float" />
              <p>{t("chaptersEmpty")}</p>
              {addButton}
            </div>
          ) : view === "shelf" ? (
            <ol className="fl-shelf">
              {added.map((c) => <ShelfCard key={c.chapterId} classCode={classCode} c={c} onRestarted={canChange ? load : undefined} onDeleted={canChange ? chapterDeleted : undefined} />)}
            </ol>
          ) : (
            <div className="board">
              {STAGES.map((s) => <BoardColumn key={s} classCode={classCode} subject={cls.subject} books={books} stage={s} list={inColumn(s)} onRestarted={canChange ? load : undefined} onDeleted={canChange ? chapterDeleted : undefined} />)}
            </div>
          )}
        </section>
        )}
        </div>

        {canChange && <DeleteClass cls={cls} subject={section ? cls.subject : undefined} chapterCount={added.length} onDeleted={() => router.push(siblings.length > 1 ? groupPage : "/")} />}
      </div>

      {(adding || askedToAdd) && canChange && (
        <AddChapterDialog classCode={classCode} subject={cls.subject} books={books} chapters={added} onClose={() => { setAdding(false); setQuery({ add: null }); }}
          onAdded={(chapterId) => router.push(`/classes/${classCode}/chapters/${chapterId}`)} />
      )}
      {shelving && canChange && <Textbooks classCode={classCode} books={books} chapters={added} onBooksChanged={load} onClose={() => setShelving(false)} />}
    </div>
  );
}
