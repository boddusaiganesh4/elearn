"use client";

import Link from "next/link";
import { Suspense, use, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Blank } from "@/components/Blank";
import { Icon, type IconName } from "@/components/icons";
import { QuestionPage } from "@/components/QuestionPage";
import { Breadcrumb, MenuButton, Modal, Pagination, ScrollArea, Tabs, ToastProvider, usePaged, useToast } from "@/components/ui";
import { plainText } from "@/lib/web/markers";
import { t } from "@/i18n";
import { ErrorAlert, Field, Loading, fmtWhen } from "@/components/common";
import { chapterPath, get, post } from "@/lib/web/api";
import type { ChapterProject, ClassView, Insights } from "@/lib/types";
import { classCrumbs } from "@/lib/web/groups";
import { classRoleOf, useMe } from "@/lib/web/me";
import { useUrlParam } from "@/lib/web/urlState";
import { shortId } from "@/lib/web/labels";
import "../../../pages.css";
import "./insights.css";

/**
 * Class insights (plan 5.3). Every learner count comes from the server already filtered by the privacy floor; this page
 * never sees a learner id.
 */
const TABS = ["help", "confusing", "questions", "quiz", "progress"] as const;
type Tab = (typeof TABS)[number];
const PERIODS = ["7", "14", "30", "90"] as const;
type Period = (typeof PERIODS)[number];
type Quiz = Insights["quizzes"][number];
type Group = Insights["needHelp"][number];
type Question = Insights["escalatedQuestions"][number];
type Title = (id?: string) => string;

const pct = (x: number) => Math.round(x * 100);
const tone = (rate: number) => (rate < 40 ? "red" : rate < 70 ? "amber" : "green");
/** Insights lists are worked through from the top, so a short page keeps each one readable. */
const PER_PAGE = 10;
const GROUPS_PER_PAGE = 10;
const QUIZ_PREVIEW_PER_PAGE = 10;

function useTeacher(classCode: string) {
  return classRoleOf(useMe(), classCode) === "teacher";
}

// ---------------------------------------------------------------- what this person likes to see first

type Prefs = { days: Period; tab: Tab };
const PREFS_KEY = "elearn.studio.insights";

function readPrefs(): Prefs {
  const fallback: Prefs = { days: "14", tab: "help" };
  if (typeof window === "undefined") return fallback;
  try {
    const p = JSON.parse(window.localStorage.getItem(PREFS_KEY) ?? "null") as Partial<Prefs> | null;
    return {
      days: p && (PERIODS as readonly string[]).includes(p.days ?? "") ? p.days! : fallback.days,
      tab: p && (TABS as readonly string[]).includes(p.tab ?? "") ? p.tab! : fallback.tab,
    };
  } catch {
    return fallback;
  }
}

function writePrefs(p: Prefs) {
  try { window.localStorage.setItem(PREFS_KEY, JSON.stringify(p)); } catch { /* private browsing: the choice just does not stick */ }
}

// ---------------------------------------------------------------- report

/** One CSV cell. Text that a spreadsheet would run as a formula (questions are typed by students) is quoted as text. */
function cell(v: string | number | undefined): string {
  let s = v === undefined ? "" : String(v);
  if (typeof v === "string" && /^[=+\-@\t\r]/.test(s)) s = `'${s}`;
  return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

function downloadReport(data: Insights, className: string, days: Period, title: Title) {
  const rows: (string | number | undefined)[][] = [
    [t("insightsTitle"), className],
    [t("insReportPeriod"), t("insPeriod", { n: days })],
    [t("insReportActive"), data.activeLearners],
    [],
    [t("quizDifficulty")],
    [t("insReportChapter"), t("insReportQuestion"), t("insReportCorrect"), t("insReportAttempts"), t("insReportLearners")],
    ...data.quizzes.map((q) => [title(q.chapterId), q.item?.stem ?? q.quizId, pct(q.correctRate), q.attempts, q.learners]),
    [],
    [t("insGroupsTitle")],
    [t("insReportChapter"), t("insReportItem"), t("insReportLearners")],
    ...data.needHelp.map((g) => [title(g.chapterId), plainText(g.label ?? g.itemId), g.learners]),
    [],
    [t("insConfusingTitle")],
    [t("insReportChapter"), t("insReportSentence"), t("insReportLearners")],
    ...data.flaggedSentences.map((f) => [title(f.chapterId), f.text ? plainText(f.text) : f.sentenceId, f.learners ?? f.count]),
    [],
    [t("insAskedTitle")],
    [t("insReportChapter"), t("insReportQuestion"), t("insReportAsked"), t("insReportReply")],
    ...data.escalatedQuestions.map((q) => [title(q.chapterId), q.questionText, q.occurredAt.slice(0, 10), q.replyText ?? ""]),
  ];
  // The byte order mark makes Excel read Hindi and Telugu as UTF-8.
  const blob = new Blob(["﻿" + rows.map((r) => r.map(cell).join(",")).join("\r\n")], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `class-insights-${days}-days.csv`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 0);
}

// ---------------------------------------------------------------- summary cards

function Spark({ values }: { values: number[] }) {
  const max = Math.max(1, ...values);
  const step = 78 / Math.max(1, values.length - 1);
  const pts = values.map((v, i) => `${(i * step).toFixed(1)},${(28 - (v / max) * 23).toFixed(1)}`);
  return (
    <svg className="ins-spark" width="86" height="34" viewBox="-2 0 86 34" aria-hidden="true" focusable="false">
      <polyline points={pts.join(" ")} fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
      <circle cx="78" cy={pts[pts.length - 1].split(",")[1]} r="3.5" fill="currentColor" />
    </svg>
  );
}

function Summary({ data, days, high }: { data: Insights; days: Period; high: number }) {
  const waiting = data.escalatedQuestions.filter((q) => !q.replied).length;
  const asked = data.escalatedQuestions.length;
  const chapters = new Set(data.flaggedSentences.map((f) => f.chapterId)).size;
  const delta = data.activeLearners - (data.previousActiveLearners ?? data.activeLearners);
  const share = data.students ? Math.min(100, Math.round((data.activeLearners / data.students) * 100)) : null;
  return (
    <ul className="ins-stats" aria-label={t("summary")}>
      <li>
        <p className="ins-stat-title"><b>{data.activeLearners}</b> {t("insStatActive")}</p>
        {data.activeLearners > 0 && data.daily && data.daily.length > 1 ? <Spark values={data.daily} /> : <span />}
        <p className="ins-stat-sub">{share === null ? t("insActiveSub", { n: days }) : t("insActiveShare", { pct: share, n: days })}</p>
        {delta !== 0 && <p className={`ins-delta${delta > 0 ? " up" : ""}`}>{t("insDelta", { d: `${delta > 0 ? "+" : "−"}${Math.abs(delta)}`, n: days })}</p>}
      </li>
      <li>
        <p className="ins-stat-title"><b>{waiting}</b> {t("insStatWaiting")}</p>
        {waiting > 0 ? <span className="ins-badge red"><Icon name="alert" size={15} />{t("insBadgeAlert")}</span> : <span />}
        <p className="ins-stat-sub">{t("insStatAsked", { total: asked, done: asked - waiting })}</p>
      </li>
      <li>
        <p className="ins-stat-title"><b>{data.flaggedSentences.length}</b> {t("statConfusing")}</p>
        {data.flaggedSentences.length > 0 ? <span className="ins-badge amber">{t("insBadgeLook")}</span> : <span />}
        <p className="ins-stat-sub">{data.flaggedSentences.length ? t("insStatFlagged", { n: chapters }) : t("insStatFlaggedNone")}</p>
      </li>
      <li>
        <p className="ins-stat-title"><b>{data.needHelp.length}</b> {t("insStatGroups")}</p>
        {high > 0 ? <span className="ins-badge red">{t("insBadgeUrgent")}</span> : <span />}
        <p className="ins-stat-sub">{data.needHelp.length ? t("insStatGroupsSub") : t("insStatGroupsNone")}</p>
      </li>
    </ul>
  );
}

// ---------------------------------------------------------------- quiz questions

type Open = { kind: "note" | "preview" | "breakdown" | "review"; quiz: Quiz };

function NoteModal({ classCode, q, onClose, onSaved }: { classCode: string; q: Quiz; onClose: () => void; onSaved: () => void }) {
  const toast = useToast();
  const wrong = q.item!.options.find((o) => o.id === q.mostChosenWrongOptionId)!;
  const [note, setNote] = useState(wrong.ifChosen ?? "");
  const [fromAi, setFromAi] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const base = chapterPath(classCode, q.chapterId!);
  async function suggest() {
    setBusy(true); setError(null);
    try {
      const r = await post<{ note: string }>(`${base}/suggest-note`, { quizId: q.quizId, optionId: wrong.id });
      setNote(r.note); setFromAi(true);
    } catch (e) { setError(e); }
    setBusy(false);
  }
  async function save() {
    setBusy(true); setError(null);
    try {
      await post(`${base}/draft/quick-edit`, { kind: "quiz_note", quizId: q.quizId, optionId: wrong.id, note });
      toast(t("insNoteSaved"));
      onSaved();
      onClose();
    } catch (e) { setError(e); setBusy(false); }
  }
  return (
    <Modal open onClose={onClose} busy={busy} title={wrong.ifChosen ? t("insEditNote") : t("insAddNote")}
      footer={<><button type="button" disabled={busy} onClick={onClose}>{t("cancel")}</button><button type="button" className="primary" disabled={busy || note === (wrong.ifChosen ?? "")} onClick={() => void save()}>{t("insSaveNote")}</button></>}>
      <ErrorAlert error={error} />
      <p className="ins-modal-stem" lang="und">{q.item!.stem}</p>
      <p>{t("insWrongOption")} <strong>{wrong.id})</strong> <span lang="und">{wrong.text}</span></p>
      <Field id="ins-note" label={t("insNoteLabel")}>
        <textarea id="ins-note" maxLength={300} value={note} lang="und" onChange={(e) => setNote(e.target.value)} />
      </Field>
      {fromAi && <p className="chip warn" role="note">{t("insAiDraft")}</p>}
      <div className="row"><button type="button" className="small" disabled={busy} onClick={() => void suggest()}>{busy ? t("mapRegenBusy") : t("insSuggestNote")}</button></div>
      <p className="hint">{t("insEditHint")}</p>
    </Modal>
  );
}

function PreviewModal({ q, onClose }: { q: Quiz; onClose: () => void }) {
  return (
    <Modal open onClose={onClose} title={t("insPreviewTitle")} footer={<button type="button" onClick={onClose}>{t("close")}</button>}>
      <p className="ins-modal-stem" lang="und">{q.item!.stem}</p>
      <ul className="ins-modal-options">
        {q.item!.options.map((o) => (
          <li key={o.id} className={o.id === q.item!.correctOptionId ? "right" : undefined}>
            <span><strong>{o.id})</strong> <span lang="und">{o.text}</span></span>
            {o.id === q.item!.correctOptionId && <small>{t("insCorrectAnswer")}</small>}
            {o.ifChosen && <small>{t("insNoteLabel")}: <span lang="und">{o.ifChosen}</span></small>}
          </li>
        ))}
      </ul>
    </Modal>
  );
}

function BreakdownModal({ q, minGroup, onClose }: { q: Quiz; minGroup: number; onClose: () => void }) {
  const share = new Map((q.choices ?? []).map((c) => [c.id, c.share]));
  return (
    <Modal open onClose={onClose} title={t("insBreakdownTitle")} description={<p>{t("insBreakdownHelp", { attempts: q.attempts, n: minGroup })}</p>}
      footer={<button type="button" onClick={onClose}>{t("close")}</button>}>
      <p className="ins-modal-stem" lang="und">{q.item!.stem}</p>
      <ul className="ins-modal-options">
        {q.item!.options.map((o) => {
          const s = share.get(o.id);
          return (
            <li key={o.id} className={o.id === q.item!.correctOptionId ? "right" : undefined}>
              <span><strong>{o.id})</strong> <span lang="und">{o.text}</span></span>
              {s !== undefined && <span className="track" aria-hidden="true"><i style={{ width: `${pct(s)}%` }} /></span>}
              <small>{s !== undefined ? t("insChosenShare", { pct: pct(s) }) : t("insChosenFew", { n: minGroup })}{o.id === q.item!.correctOptionId ? ` · ${t("insCorrectAnswer")}` : ""}</small>
            </li>
          );
        })}
      </ul>
    </Modal>
  );
}

function ReviewModal({ classCode, q, onClose, onSaved }: { classCode: string; q: Quiz; onClose: () => void; onSaved: () => void }) {
  const toast = useToast();
  const [front, setFront] = useState(q.item!.stem);
  const [back, setBack] = useState(q.item!.options.find((o) => o.id === q.item!.correctOptionId)?.text ?? "");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>(null);
  async function save() {
    setBusy(true); setError(null);
    try {
      await post(`${chapterPath(classCode, q.chapterId!)}/draft/quick-edit`, { kind: "flashcard_add", quizId: q.quizId, front, back });
      toast(t("insReviewSaved"));
      onSaved();
      onClose();
    } catch (e) { setError(e); setBusy(false); }
  }
  return (
    <Modal open onClose={onClose} busy={busy} title={t("insReviewCreate")} description={<p>{t("insReviewHelp")}</p>}
      footer={<><button type="button" disabled={busy} onClick={onClose}>{t("cancel")}</button><button type="button" className="primary" disabled={busy || !front.trim() || !back.trim()} onClick={() => void save()}>{t("insReviewSave")}</button></>}>
      <ErrorAlert error={error} />
      <Field id="ins-front" label={t("insReviewFront")}><textarea id="ins-front" maxLength={500} value={front} lang="und" onChange={(e) => setFront(e.target.value)} /></Field>
      <Field id="ins-back" label={t("insReviewBack")}><textarea id="ins-back" maxLength={1000} value={back} lang="und" onChange={(e) => setBack(e.target.value)} /></Field>
      <p className="hint">{t("insEditHint")}</p>
    </Modal>
  );
}

function QuizCard({ classCode, q, title, onOpen }: { classCode: string; q: Quiz; title: Title; onOpen: (o: Open) => void }) {
  const teacher = useTeacher(classCode);
  const wrong = q.item?.options.find((o) => o.id === q.mostChosenWrongOptionId);
  const rate = pct(q.correctRate);
  const meta = [t("attempts", { n: q.attempts }), q.learners !== undefined && t("insLearners", { n: q.learners }), q.tutorFirstRate !== undefined && t("insTutorFirst", { pct: pct(q.tutorFirstRate) })].filter(Boolean).join(" · ");
  const name = q.item?.stem ?? q.quizId;
  return (
    <li className="ins-quiz">
      <div className="ins-quiz-grid">
        <p className="ins-from">{title(q.chapterId)} · {q.quizId}</p>
        <span className={`ins-badge ${tone(rate)}`}>{rate < 70 && <Icon name="alert" size={15} />}{t("correctRate", { pct: rate })}</span>
        <p className="ins-stem" lang="und">{name}</p>
        <div className={`ins-rate ${tone(rate)}`} aria-hidden="true"><i style={{ width: `${rate}%` }} /></div>
      </div>
      <p>{meta}</p>
      {q.mostChosenWrongOptionId && (wrong
        ? <p>{t("insWrongOption")} <strong>{wrong.id})</strong> <span lang="und">{wrong.text}</span>{q.mostChosenWrongShare !== undefined && ` (${t("insOfErrors", { pct: pct(q.mostChosenWrongShare) })})`}</p>
        : <p>{t("commonWrong", { id: q.mostChosenWrongOptionId })}</p>)}
      {q.item && (
        <div className="ins-acts">
          {teacher && q.chapterId && wrong && (
            <button type="button" onClick={() => onOpen({ kind: "note", quiz: q })}><Icon name="pen" size={16} />{wrong.ifChosen ? t("insEditNote") : t("insAddNote")}<span className="sr-only">: {name}</span></button>
          )}
          <button type="button" onClick={() => onOpen({ kind: "preview", quiz: q })}><Icon name="eye" size={16} />{t("insPreview")}<span className="sr-only">: {name}</span></button>
          <button type="button" onClick={() => onOpen({ kind: "breakdown", quiz: q })}><Icon name="analytics" size={16} />{t("insBreakdown")}<span className="sr-only">: {name}</span></button>
        </div>
      )}
    </li>
  );
}

type QuizSort = "hardest" | "easiest" | "attempts";

function QuizPanel({ classCode, data, title, perPage, onOpen }: { classCode: string; data: Insights; title: Title; perPage: number; onOpen: (o: Open) => void }) {
  const [filter, setFilter] = useState("");
  const [sort, setSort] = useState<QuizSort>("hardest");
  const needle = filter.trim().toLocaleLowerCase();
  const found = data.quizzes
    .filter((q) => !needle || `${title(q.chapterId)} ${q.item?.stem ?? ""} ${q.quizId}`.toLocaleLowerCase().includes(needle))
    .sort((a, b) => (sort === "attempts" ? b.attempts - a.attempts : sort === "easiest" ? b.correctRate - a.correctRate : a.correctRate - b.correctRate));
  const paged = usePaged(found, perPage, `${needle}|${sort}`);
  return (
    <section className="ins-panel" aria-labelledby="qd">
      <div className="ins-panel-head">
        <div>
          <h2 id="qd">{t("quizDifficulty")}</h2>
          <p>{t("quizDifficultyHint")}</p>
        </div>
        {data.quizzes.length > 0 && (
          <div className="ins-controls">
            <div className="search">
              <label htmlFor="quiz-filter" className="sr-only">{t("insFilterTopic")}</label>
              <span className="search-icon" aria-hidden="true"><Icon name="search" size={18} /></span>
              <input id="quiz-filter" type="search" placeholder={t("insFilterTopic")} value={filter} onChange={(e) => setFilter(e.target.value)} />
            </div>
            <select aria-label={t("insSortLabel")} value={sort} onChange={(e) => setSort(e.target.value as QuizSort)}>
              <option value="hardest">{t("insSortHardest")}</option>
              <option value="easiest">{t("insSortEasiest")}</option>
              <option value="attempts">{t("insSortAttempts")}</option>
            </select>
          </div>
        )}
      </div>
      {data.quizzes.length === 0 ? <Blank icon="analytics" title={t("noQuizData")}><p>{t("quizEmptyHelp", { n: data.minGroup })}</p></Blank>
        : found.length === 0 ? <Blank icon="search" title={t("insNoQuizMatch")} />
        : <ScrollArea label={t("quizDifficulty")} resetKey={paged.page}><ul className="ins-list">{paged.visible.map((q) => <QuizCard key={`${q.chapterId}/${q.quizId}`} classCode={classCode} q={q} title={title} onOpen={onOpen} />)}</ul></ScrollArea>}
      <Pagination label={t("quizDifficulty")} page={paged.page} pageSize={perPage} total={found.length} onPage={paged.setPage} />
    </section>
  );
}

// ---------------------------------------------------------------- who needs help

const quizOf = (data: Insights, g: Group) => (g.kind === "quiz" ? data.quizzes.find((q) => q.chapterId === g.chapterId && q.quizId === g.itemId) : undefined);

/** A group is urgent when most answers to its question are wrong, or when it is half of the learners who were active. */
function isHigh(data: Insights, g: Group) {
  const q = quizOf(data, g);
  return (q !== undefined && q.correctRate < 0.4) || (data.activeLearners > 0 && g.learners * 2 >= data.activeLearners);
}

function GroupCard({ classCode, data, g, title, onOpen }: { classCode: string; data: Insights; g: Group; title: Title; onOpen: (o: Open) => void }) {
  const teacher = useTeacher(classCode);
  const q = quizOf(data, g);
  const wrong = q?.item?.options.find((o) => o.id === q.mostChosenWrongOptionId);
  const high = isHigh(data, g);
  const label = plainText(g.label ?? g.itemId);
  return (
    <li className={`ins-group-card ${high ? "high" : "targeted"}`}>
      <div className="ins-group-top">
        <h3><Icon name="alert" size={20} />{t(g.kind === "quiz" ? "insGroupQuiz" : "insGroupCard", { n: g.learners })}</h3>
        <span className={`ins-badge ${high ? "red" : "amber"}`}>{high ? t("insHigh") : t("insTargeted")}</span>
      </div>
      <p>{title(g.chapterId)}</p>
      <p className="ins-stem" lang="und">{label}</p>
      {wrong && <p>{t("insPattern")} <span lang="und">{wrong.ifChosen || wrong.text}</span></p>}
      <div className="ins-acts">
        <Link className="btn" href={`/classes/${classCode}/chapters/${g.chapterId}?panel=review&tab=${g.kind === "quiz" ? "quiz" : "flashcards"}`}><Icon name="classes" size={16} />{t("insOpenItem")}<span className="sr-only">: {label}</span></Link>
        {teacher && q?.item && <button type="button" onClick={() => onOpen({ kind: "review", quiz: q })}><Icon name="plus" size={16} />{t("insReviewCreate")}<span className="sr-only">: {label}</span></button>}
      </div>
    </li>
  );
}

type GroupSort = "urgent" | "learners" | "chapter";

function HelpTab({ classCode, data, title, onOpen, goTo }: { classCode: string; data: Insights; title: Title; onOpen: (o: Open) => void; goTo: (t: Tab) => void }) {
  const [sort, setSort] = useState<GroupSort>("urgent");
  const sorted = [...data.needHelp].sort((a, b) => (
    sort === "chapter" ? title(a.chapterId).localeCompare(title(b.chapterId))
      : sort === "urgent" ? Number(isHigh(data, b)) - Number(isHigh(data, a)) || b.learners - a.learners
      : b.learners - a.learners
  ));
  const groups = usePaged(sorted, GROUPS_PER_PAGE, sort);
  return (
    <div className="ins-cols">
      <div className="ins-col">
        <section className="ins-panel" aria-labelledby="help-h">
          <div className="ins-panel-head">
            <div>
              <h2 id="help-h">{t("insGroupsTitle")}{data.needHelp.length > 0 && <span className="ins-count">{data.needHelp.length}</span>}</h2>
              <p>{t("insHelpHint")}</p>
            </div>
            {data.needHelp.length > 1 && (
              <div className="ins-controls">
                <select aria-label={t("insSortLabel")} value={sort} onChange={(e) => setSort(e.target.value as GroupSort)}>
                  <option value="urgent">{t("insSortUrgent")}</option>
                  <option value="learners">{t("insSortLearners")}</option>
                  <option value="chapter">{t("insSortChapter")}</option>
                </select>
              </div>
            )}
          </div>
          {data.needHelp.length === 0 ? <Blank icon="people" title={t("insHelpEmpty")}><p>{t("insHelpNone", { n: data.minGroup })}</p></Blank> : (
            <ScrollArea label={t("insGroupsTitle")} resetKey={groups.page}>
              <ul className="ins-list">
                {groups.visible.map((g) => <GroupCard key={`${g.kind}/${g.chapterId}/${g.itemId}`} classCode={classCode} data={data} g={g} title={title} onOpen={onOpen} />)}
              </ul>
            </ScrollArea>
          )}
          <Pagination label={t("insGroupsTitle")} page={groups.page} pageSize={GROUPS_PER_PAGE} total={data.needHelp.length} onPage={groups.setPage} />
        </section>
        <section className="ins-panel" aria-labelledby="top-h">
          <div className="ins-panel-head"><div><h2 id="top-h">{t("insTopConfusing")}{data.flaggedSentences.length > 0 && <span className="ins-count">{data.flaggedSentences.length}</span>}</h2></div></div>
          {data.flaggedSentences.length === 0 ? <Blank icon="flag" title={t("insConfusingEmpty")}><p>{t("insConfusingNone", { n: data.minGroup })}</p></Blank> : (
            <>
              <ul className="ins-peek">
                {data.flaggedSentences.slice(0, 3).map((f) => (
                  <li key={`${f.chapterId}/${f.sentenceId}`}>
                    <p lang="und">{f.text ? plainText(f.text) : shortId(f.sentenceId)}</p>
                    <div className="row">
                      <span className="muted">{title(f.chapterId)} · {t("insFlaggedBy", { n: f.learners ?? f.count })}</span>
                      {f.chapterId && <Link href={`/classes/${classCode}/chapters/${f.chapterId}?sentence=${f.sentenceId}`}>{t("insFixSentence")}</Link>}
                    </div>
                  </li>
                ))}
              </ul>
              <div className="ins-more"><button type="button" onClick={() => goTo("confusing")}>{t("insSeeAll")}<Icon name="arrow" size={17} /></button></div>
            </>
          )}
        </section>
      </div>
      <QuizPanel classCode={classCode} data={data} title={title} perPage={QUIZ_PREVIEW_PER_PAGE} onOpen={onOpen} />
    </div>
  );
}

// ---------------------------------------------------------------- what is confusing

function ConfusingTab({ classCode, data, title, lang }: { classCode: string; data: Insights; title: Title; lang: string }) {
  const max = Math.max(1, ...data.flaggedSentences.map((f) => f.learners ?? f.count));
  const sentences = usePaged(data.flaggedSentences, PER_PAGE);
  return (
    <section className="ins-panel" aria-labelledby="conf-h">
      <div className="ins-panel-head">
        <div>
          <h2 id="conf-h">{t("insConfusingTitle")}</h2>
          <p>{t("insConfusingHint")}</p>
        </div>
      </div>
      {data.flaggedSentences.length === 0 ? <Blank icon="flag" title={t("insConfusingEmpty")}><p>{t("insConfusingNone", { n: data.minGroup })}</p></Blank> : (
        <ScrollArea label={t("insConfusingTitle")} resetKey={sentences.page}>
        <ol className="ins-heat" start={(sentences.page - 1) * PER_PAGE + 1}>
          {sentences.visible.map((f) => {
            const n = f.learners ?? f.count;
            return (
              <li key={`${f.chapterId}/${f.sentenceId}`} style={{ ["--heat" as string]: String(n / max) }}>
                <p lang={lang} className="ins-sentence">{f.text ? plainText(f.text) : <code>{shortId(f.sentenceId)}</code>}</p>
                <p className="row fine">
                  <span className="chip">{t("insFlaggedBy", { n })}</span>
                  <span className="muted">{title(f.chapterId)} · {shortId(f.sentenceId)}</span>
                  {f.chapterId && <Link href={`/classes/${classCode}/chapters/${f.chapterId}?sentence=${f.sentenceId}`}>{t("insFixSentence")}</Link>}
                </p>
              </li>
            );
          })}
        </ol>
        </ScrollArea>
      )}
      <Pagination label={t("insConfusingTitle")} page={sentences.page} pageSize={PER_PAGE} total={data.flaggedSentences.length} onPage={sentences.setPage} />
    </section>
  );
}

// ---------------------------------------------------------------- what did they ask

/** A follow-up from the learner app carries the message it answers as its first line: ↩ “…”. */
function splitQuote(text: string): { quoted?: string; body: string } {
  const m = /^↩ “(.*)”\n([\s\S]+)$/.exec(text);
  return m ? { quoted: m[1], body: m[2] } : { body: text };
}

/** One question with its reply tools: a card in the list, or the conversation in the chat view (`where` set). */
function QuestionCard({ classCode, q, onDone, where }: { classCode: string; q: Question; onDone: () => void; where?: string }) {
  const chat = where !== undefined;
  const { quoted, body } = splitQuote(q.questionText);
  const teacher = useTeacher(classCode);
  const [text, setText] = useState("");
  const [fromAi, setFromAi] = useState(false);
  const [cites, setCites] = useState<string[]>(q.paragraphIds ?? []);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("");
  const [error, setError] = useState<unknown>(null);
  const [qaOpen, setQaOpen] = useState(false);
  const [open, setOpen] = useState(false);
  const replyRef = useRef<HTMLTextAreaElement>(null);
  const [alt, setAlt] = useState("");
  const [answer, setAnswer] = useState("");
  const altRef = useRef<HTMLInputElement>(null);

  async function suggest() {
    setBusy(true); setError(null); setMsg("");
    try {
      const r = await post<{ answer: string; paragraphIds: string[] }>(`/v1/classes/${classCode}/questions/${q.eventId}/suggest`);
      setText(r.answer); setFromAi(true);
      if (r.paragraphIds.length) setCites(r.paragraphIds);
    } catch (e) { setError(e); } finally { setBusy(false); }
  }
  async function send(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true); setError(null);
    try {
      await post(`/v1/classes/${classCode}/questions/${q.eventId}/reply`, { text });
      setMsg(t("replySent")); setAnswer(text); setText(""); setFromAi(false); if (chat) setOpen(false); onDone();
    } catch (err) { setError(err); } finally { setBusy(false); }
  }
  async function addQa(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true); setError(null);
    try {
      await post(`${chapterPath(classCode, q.chapterId!)}/draft/quick-edit`, { kind: "qa_add", questions: [body, alt], answer, paragraphIds: cites });
      setMsg(t("insQaAdded")); setQaOpen(false); setAlt("");
    } catch (err) { setError(err); } finally { setBusy(false); }
  }

  function openQa() {
    setQaOpen(!qaOpen);
    setAnswer((a) => a || text || q.replyText || "");
    setTimeout(() => altRef.current?.focus(), 0);
  }

  const replyForm = (
    <form onSubmit={send}>
      <Field id={`r-${q.eventId}`} label={t("replyLabel")}>
        <textarea ref={replyRef} id={`r-${q.eventId}`} maxLength={1000} required value={text} lang="und" onChange={(e) => { setText(e.target.value); setMsg(""); }} />
      </Field>
      {fromAi && <p className="chip warn" role="note">{t("insAiDraft")}{cites.length ? ` · ${t("insCites", { ids: shortId(cites.join(", ")) })}` : ""}</p>}
      <div className="row">
        {q.chapterId && <button type="button" className="small" disabled={busy} onClick={() => void suggest()}>{busy ? t("mapRegenBusy") : t("insSuggestReply")}</button>}
        <button className="primary small" disabled={busy || !text.trim()}>{t("sendReply")}</button>
        {!chat && q.chapterId && <button type="button" className="small" aria-expanded={qaOpen} onClick={openQa}>{t("insAddQa")}</button>}
        {!chat && <button type="button" className="small ghost" onClick={() => { setOpen(false); setQaOpen(false); }}>{t("close")}</button>}
        {!chat && <span role="status" className="muted"> {msg}</span>}
      </div>
    </form>
  );
  const qaForm = teacher && qaOpen && (
    <form className="ins-qa" onSubmit={addQa} aria-label={t("insAddQa")}>
      <p className="hint">{t("insQaHelp")}</p>
      <Field id={`alt-${q.eventId}`} label={t("insQaAlt")}><input ref={altRef} id={`alt-${q.eventId}`} required maxLength={500} lang="und" value={alt} onChange={(e) => setAlt(e.target.value)} /></Field>
      <Field id={`ans-${q.eventId}`} label={t("insQaAnswer")}><textarea id={`ans-${q.eventId}`} required maxLength={1000} lang="und" value={answer} onChange={(e) => setAnswer(e.target.value)} /></Field>
      <Field id={`cit-${q.eventId}`} label={t("insQaCites")}>
        <input id={`cit-${q.eventId}`} required value={cites.join(", ")} onChange={(e) => setCites(e.target.value.split(/[\s,]+/).filter(Boolean))} placeholder="p002, p003" />
      </Field>
      <button className="primary small" disabled={busy || !alt.trim() || !answer.trim() || !cites.length}>{t("insQaSave")}</button>
      <p className="hint">{t("insEditHint")}</p>
    </form>
  );
  const quote = quoted && <span className="ins-quoted">{t("insAnswering")} <span lang="und">{quoted}</span></span>;

  if (chat) {
    return (
      <div className="ins-room">
        <header>
          <b>{t("insStudent")}</b>
          <small>{where}</small>
          <QuestionPage classCode={classCode} chapterId={q.chapterId} paragraphId={q.paragraphIds?.[0]} />
        </header>
        <div className="ins-msgs">
          <p className="ins-msg">{quote}<span lang="und">{body}</span><small>{fmtWhen(q.occurredAt)}</small></p>
          {q.replyText && <p className="ins-msg out"><span lang="und">{q.replyText}</span><small>{t("insSent")}</small></p>}
          {teacher && q.replied && q.chapterId && <button type="button" className="small ins-after" aria-expanded={qaOpen} onClick={openQa}>{t("insAddQaEveryone")}</button>}
        </div>
        <ErrorAlert error={error} />
        <p role="status" className="muted fine">{msg}</p>
        {qaForm}
        {teacher && (q.replied && !open
          ? <button type="button" className="small" onClick={() => { setOpen(true); setTimeout(() => replyRef.current?.focus(), 0); }}>{t("replyAgain")}</button>
          : replyForm)}
      </div>
    );
  }

  return (
    <li className="card">
      {quote && <p className="fine">{quote}</p>}
      <p><strong lang="und">{body}</strong></p>
      <p className="row fine"><span className={`chip ${q.replied ? "ok" : "warn"}`}>{q.replied ? t("replied") : t("waiting")}</span><span className="muted">{fmtWhen(q.occurredAt)}</span><QuestionPage classCode={classCode} chapterId={q.chapterId} paragraphId={q.paragraphIds?.[0]} /></p>
      {q.replyText && <p className="muted">{t("insYourReply")} <span lang="und">{q.replyText}</span></p>}
      <ErrorAlert error={error} />
      {teacher && !open && (
        <button type="button" className="small" aria-expanded="false" onClick={() => { setOpen(true); setTimeout(() => replyRef.current?.focus(), 0); }}>
          {q.replied ? t("replyAgain") : t("reply")}<span className="sr-only">: {body}</span>
        </button>
      )}
      {teacher && open && replyForm}
      {qaForm}
    </li>
  );
}

const VIEW_KEY = "elearn.studio.questions";
type QuestionsView = "list" | "chat";

/** Questions one at a time, as a conversation: waiting ones first, then the newest. */
function QuestionChat({ classCode, data, title, reload }: { classCode: string; data: Insights; title: Title; reload: () => void }) {
  const [picked, setPicked] = useState<string | null>(null);
  const list = useMemo(
    () => [...data.escalatedQuestions].sort((a, b) => Number(a.replied) - Number(b.replied) || b.occurredAt.localeCompare(a.occurredAt)),
    [data.escalatedQuestions],
  );
  const current = list.find((q) => q.eventId === picked) ?? list[0];
  const where = (q: Question) => {
    const para = q.paragraphIds?.[0];
    return `${title(q.chapterId)} · ${para ? t("insParagraph", { id: shortId(para) }) : t("insNoParagraph")}`;
  };
  return (
    <div className="ins-chat">
      <ul className="ins-threads" aria-label={t("insAskedTitle")}>
        {list.map((q) => (
          <li key={q.eventId}>
            <button type="button" aria-current={q.eventId === current.eventId} onClick={() => setPicked(q.eventId)}>
              <span>
                <b lang="und">{splitQuote(q.questionText).body}</b>
                <small>{where(q)}</small>
              </span>
              <span className={`chip ${q.replied ? "ok" : "warn"}`}>{q.replied ? t("replied") : t("insNew")}</span>
            </button>
          </li>
        ))}
      </ul>
      {/* Once the teacher starts on a question it stays open, even as the list re-orders. */}
      <div onFocusCapture={() => setPicked(current.eventId)}>
        <QuestionCard key={current.eventId} classCode={classCode} q={current} where={where(current)} onDone={reload} />
      </div>
    </div>
  );
}

function QuestionsTab({ classCode, data, title, reload }: { classCode: string; data: Insights; title: Title; reload: () => void }) {
  const groups = useMemo(() => {
    const m = new Map<string, { label: string; items: Question[] }>();
    for (const q of data.escalatedQuestions) {
      const para = q.paragraphIds?.[0];
      const key = `${q.chapterId ?? ""}/${para ?? ""}`;
      if (!m.has(key)) m.set(key, { label: `${title(q.chapterId)} · ${para ? t("insParagraph", { id: shortId(para) }) : t("insNoParagraph")}`, items: [] });
      m.get(key)!.items.push(q);
    }
    // unanswered groups first, then the largest
    return [...m.entries()].sort(([, a], [, b]) => Number(b.items.some((q) => !q.replied)) - Number(a.items.some((q) => !q.replied)) || b.items.length - a.items.length);
  }, [data.escalatedQuestions, title]);
  const waiting = data.escalatedQuestions.filter((q) => !q.replied).length;
  const paged = usePaged(groups, PER_PAGE);
  const [view, setView] = useState<QuestionsView>(() => (typeof window !== "undefined" && window.localStorage.getItem(VIEW_KEY) === "chat" ? "chat" : "list"));
  const show = (next: QuestionsView) => {
    setView(next);
    try { window.localStorage.setItem(VIEW_KEY, next); } catch { /* private browsing: the choice just does not stick */ }
  };
  return (
    <section className="ins-panel" aria-labelledby="in">
      <div className="ins-panel-head">
        <div>
          <h2 id="in">{t("insAskedTitle")}</h2>
          <p>{t(view === "list" ? "insAskedHint" : "insAskedChatHint", { n: waiting })}</p>
        </div>
        <div className="ins-view" role="group" aria-label={t("insView")}>
          {(["list", "chat"] as const).map((v) => <button key={v} type="button" aria-pressed={view === v} onClick={() => show(v)}>{t(v === "list" ? "insViewList" : "insViewChat")}</button>)}
        </div>
      </div>
      {groups.length === 0 ? <Blank icon="chat" title={t("noQuestions")}><p>{t("questionsEmptyHelp")}</p></Blank> : view === "chat" ? <QuestionChat classCode={classCode} data={data} title={title} reload={reload} /> : (
        <ScrollArea label={t("insAskedTitle")} max={640} resetKey={paged.page}>
          {paged.visible.map(([key, g]) => (
            <section key={key} aria-label={g.label} className="ins-group">
              <h3>{g.label} <span className="muted fine">({g.items.length})</span></h3>
              <ul className="plain">{g.items.map((q) => <QuestionCard key={q.eventId} classCode={classCode} q={q} onDone={reload} />)}</ul>
            </section>
          ))}
        </ScrollArea>
      )}
      {view === "list" && <Pagination label={t("insAskedTitle")} page={paged.page} pageSize={PER_PAGE} total={groups.length} onPage={paged.setPage} />}
    </section>
  );
}

// ---------------------------------------------------------------- student progress

function ProgressTab({ data, title }: { data: Insights; title: Title }) {
  const rows = data.progress ?? [];
  const most = Math.max(1, ...rows.flatMap((r) => [r.opened ?? 0, r.quizzed ?? 0, r.reviewed ?? 0]));
  const paged = usePaged(rows, PER_PAGE);
  const value = (label: string, n: number | undefined) => (
    <span className="ins-cell">
      <span>{label}</span>
      <b>{n === undefined ? t("insFewer", { n: data.minGroup }) : t("insLearners", { n })}</b>
      <span className="ins-rate" aria-hidden="true"><i style={{ width: `${((n ?? 0) / most) * 100}%` }} /></span>
    </span>
  );
  return (
    <section className="ins-panel" aria-labelledby="prog-h">
      <div className="ins-panel-head">
        <div>
          <h2 id="prog-h">{t("insProgressTitle")}</h2>
          <p>{t("insProgressHint")}</p>
        </div>
      </div>
      {rows.length === 0 ? <Blank icon="trend" title={t("insProgressEmpty")}><p>{t("insProgressEmptyHelp")}</p></Blank> : (
        <ScrollArea label={t("insProgressTitle")} resetKey={paged.page}>
        <ul className="ins-progress">
          {paged.visible.map((r) => (
            <li key={r.chapterId}>
              <strong>{title(r.chapterId)}</strong>
              {value(t("insOpened"), r.opened)}
              {value(t("insQuizzed"), r.quizzed)}
              {value(t("insReviewed"), r.reviewed)}
            </li>
          ))}
        </ul>
        </ScrollArea>
      )}
      <Pagination label={t("insProgressTitle")} page={paged.page} pageSize={PER_PAGE} total={rows.length} onPage={paged.setPage} />
    </section>
  );
}

// ---------------------------------------------------------------- settings

function SettingsModal({ classCode, minGroup, prefs, onSave, onClose }: { classCode: string; minGroup: number; prefs: Prefs; onSave: (p: Prefs) => void; onClose: () => void }) {
  const [draft, setDraft] = useState(prefs);
  return (
    <Modal open onClose={onClose} title={t("insSettingsTitle")} description={<p>{t("insSettingsHelp")}</p>}
      footer={<><button type="button" onClick={onClose}>{t("cancel")}</button><button type="button" className="primary" onClick={() => { onSave(draft); onClose(); }}>{t("insSettingsSave")}</button></>}>
      <Field id="ins-pref-days" label={t("insSettingsPeriod")}>
        <select id="ins-pref-days" value={draft.days} onChange={(e) => setDraft({ ...draft, days: e.target.value as Period })}>
          {PERIODS.map((p) => <option key={p} value={p}>{t("insPeriod", { n: p })}</option>)}
        </select>
      </Field>
      <Field id="ins-pref-tab" label={t("insSettingsTab")}>
        <select id="ins-pref-tab" value={draft.tab} onChange={(e) => setDraft({ ...draft, tab: e.target.value as Tab })}>
          {TABS.map((x) => <option key={x} value={x}>{tabLabel(x)}</option>)}
        </select>
      </Field>
      <p className="hint">{t("insFloor", { n: minGroup })}</p>
      <p><Link href={`/classes/${classCode}/members`}>{t("insSettingsMembers")}</Link></p>
    </Modal>
  );
}

// ---------------------------------------------------------------- page

function tabLabel(x: Tab) {
  return { help: t("insTabHelp"), confusing: t("insTabConfusing"), questions: t("insTabQuestions"), quiz: t("insTabQuiz"), progress: t("insTabProgress") }[x];
}

export default function InsightsPage({ params }: { params: Promise<{ classCode: string }> }) {
  const { classCode } = use(params);
  // The tab and period live in the URL (useSearchParams), which needs a Suspense boundary.
  return <Suspense fallback={<div className="page"><Loading /></div>}><ToastProvider><InsightsView classCode={classCode} /></ToastProvider></Suspense>;
}

function InsightsView({ classCode }: { classCode: string }) {
  const [data, setData] = useState<Insights | null>(null);
  const [error, setError] = useState<unknown>(null);
  const [chapters, setChapters] = useState<ChapterProject[]>([]);
  const [lang, setLang] = useState("und");
  const [cls, setCls] = useState<ClassView | null>(null);
  const className = cls?.name ?? classCode;
  const [prefs, setPrefs] = useState<Prefs>(readPrefs);
  const [tab, setTab] = useUrlParam<Tab>("tab", TABS, prefs.tab);
  const [days, setDays] = useUrlParam<Period>("days", PERIODS, prefs.days);
  const [open, setOpen] = useState<Open | null>(null);
  const [settings, setSettings] = useState(false);
  const toast = useToast();
  useEffect(() => {
    get<ChapterProject[]>(`/v1/classes/${classCode}/chapters`).then(setChapters).catch(() => setChapters([]));
    get<ClassView>(`/v1/classes/${classCode}`).then((c) => { setLang(c.language); setCls(c); }).catch(() => undefined);
  }, [classCode]);
  const load = useCallback(() => get<Insights>(`/v1/classes/${classCode}/insights?days=${days}`).then((d) => { setData(d); setError(null); }).catch(setError), [classCode, days]);
  useEffect(() => { void load(); }, [load]);
  const title = useCallback((id?: string) => chapters.find((c) => c.chapterId === id)?.title ?? id ?? "", [chapters]);

  const waiting = data?.escalatedQuestions.filter((q) => !q.replied).length ?? 0;
  const high = data ? data.needHelp.filter((g) => isHigh(data, g)).length : 0;
  const counts: Record<Tab, number> = {
    help: data?.needHelp.length ?? 0,
    confusing: data?.flaggedSentences.length ?? 0,
    questions: waiting,
    quiz: data?.quizzes.length ?? 0,
    progress: 0,
  };
  const hard = data?.quizzes.filter((q) => q.correctRate < 0.4).length ?? 0;
  const alerts = [
    ...(waiting ? [{ label: t("insAlertWaiting", { n: waiting }), onSelect: () => setTab("questions") }] : []),
    ...(high ? [{ label: t("insAlertGroups", { n: high }), onSelect: () => setTab("help") }] : []),
    ...(hard ? [{ label: t("insAlertHard", { n: hard }), onSelect: () => setTab("quiz") }] : []),
  ];
  // Nothing at all has come back yet: say how data gets here instead of showing only empty lists.
  const quiet = !!data && data.activeLearners === 0 && !data.needHelp.length && !data.quizzes.length && !data.flaggedSentences.length && !data.escalatedQuestions.length;
  const tool = (icon: IconName, label: string, onClick: () => void) => (
    <button type="button" disabled={!data} onClick={onClick}><Icon name={icon} size={18} />{label}</button>
  );
  return (
    <div className="page ins-page">
      <Breadcrumb items={[...classCrumbs(cls, classCode), { label: t("insightsTitle") }]} />
      <header className="ins-head">
        <div>
          <h1>{t("insightsTitle")}</h1>
          <p>{className} · {t("insightsBasis")}</p>
        </div>
        <div className="ins-tools">
          <span className="ins-period">
            <Icon name="calendar" size={18} />
            <select aria-label={t("insPeriodLabel")} value={days} onChange={(e) => setDays(e.target.value as Period)}>
              {PERIODS.map((p) => <option key={p} value={p}>{t("insPeriod", { n: p })}</option>)}
            </select>
          </span>
          {tool("download", t("insExport"), () => { if (data) { downloadReport(data, className, days, title); toast(t("insExported")); } })}
          {tool("settings", t("navSettings"), () => setSettings(true))}
          <MenuButton className="" label={t("insAlerts", { n: alerts.length })} items={alerts.length ? alerts : [{ label: t("insAlertsNone"), disabled: true, onSelect: () => undefined }]}>
            <Icon name="bell" size={18} />{t("insAlerts", { n: alerts.length })}
          </MenuButton>
        </div>
      </header>
      <ErrorAlert error={error} />
      {!data ? (!error && <Loading />) : (
        <>
          <div className="ins-floor" role="note">
            <Icon name="lock" size={18} />
            <p><strong>{t("insPrivacy")}</strong> · {t("insFloor", { n: data.minGroup })}{data.hiddenBelowFloor > 0 && <> {t("insHidden", { n: data.hiddenBelowFloor })}</>}</p>
          </div>
          {quiet && (
            <section className="card ins-quiet" aria-labelledby="quiet-h">
              <div>
                <h2 id="quiet-h">{t("insQuietTitle")}</h2>
                <ol>
                  <li>{t("insQuiet1")}</li>
                  <li>{t("insQuiet2")}</li>
                  <li>{t("insQuiet3", { n: data.minGroup })}</li>
                </ol>
              </div>
              <div className="row">
                <Link className="btn primary" href={`/classes/${classCode}/card`}><Icon name="printer" size={18} />{t("cardLink")}</Link>
                <Link className="btn" href={`/classes/${classCode}`}>{t("openClass")}</Link>
              </div>
            </section>
          )}
          <Summary data={data} days={days} high={high} />
          <Tabs label={t("insightsTitle")} idBase="ins" value={tab} onChange={setTab}
            tabs={TABS.map((x) => ({ id: x, label: tabLabel(x), count: counts[x] || undefined }))} />
          <div role="tabpanel" id="ins-panel" aria-labelledby={`ins-tab-${tab}`}>
            {tab === "help" && <HelpTab classCode={classCode} data={data} title={title} onOpen={setOpen} goTo={setTab} />}
            {tab === "confusing" && <ConfusingTab classCode={classCode} data={data} title={title} lang={lang} />}
            {tab === "questions" && <QuestionsTab classCode={classCode} data={data} title={title} reload={load} />}
            {tab === "quiz" && <QuizPanel classCode={classCode} data={data} title={title} perPage={PER_PAGE} onOpen={setOpen} />}
            {tab === "progress" && <ProgressTab data={data} title={title} />}
          </div>
          {open?.kind === "note" && <NoteModal classCode={classCode} q={open.quiz} onClose={() => setOpen(null)} onSaved={() => void load()} />}
          {open?.kind === "preview" && <PreviewModal q={open.quiz} onClose={() => setOpen(null)} />}
          {open?.kind === "breakdown" && <BreakdownModal q={open.quiz} minGroup={data.minGroup} onClose={() => setOpen(null)} />}
          {open?.kind === "review" && <ReviewModal classCode={classCode} q={open.quiz} onClose={() => setOpen(null)} onSaved={() => void load()} />}
          {settings && <SettingsModal classCode={classCode} minGroup={data.minGroup} prefs={prefs} onClose={() => setSettings(false)}
            onSave={(p) => { writePrefs(p); setPrefs(p); setTab(p.tab); setDays(p.days); toast(t("insSettingsSaved")); }} />}
        </>
      )}
    </div>
  );
}
