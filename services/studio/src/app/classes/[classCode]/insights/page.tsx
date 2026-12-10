"use client";

import Link from "next/link";
import { Suspense, use, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { t } from "@/i18n";
import { ErrorAlert, Field, Loading, fmtWhen } from "@/components/common";
import { chapterPath, get, post } from "@/lib/web/api";
import type { ChapterProject, Insights } from "@/lib/types";
import { classRoleOf, useMe } from "@/lib/web/me";
import { useUrlParam } from "@/lib/web/urlState";

/**
 * Insights v2 (plan 5.3): three questions, one tab each. Every learner count comes from the server already filtered by the
 * privacy floor; this page never sees a learner id.
 */
const TABS = ["help", "confusing", "questions"] as const;
type Tab = (typeof TABS)[number];
type Quiz = Insights["quizzes"][number];
type Question = Insights["escalatedQuestions"][number];

const pct = (x: number) => Math.round(x * 100);

function useTeacher(classCode: string) {
  return classRoleOf(useMe(), classCode) === "teacher";
}

// ---------------------------------------------------------------- who needs help

function QuizItem({ classCode, q, title, onSaved }: { classCode: string; q: Quiz; title: (id?: string) => string; onSaved: () => void }) {
  const teacher = useTeacher(classCode);
  const wrong = q.item?.options.find((o) => o.id === q.mostChosenWrongOptionId);
  const [note, setNote] = useState(wrong?.ifChosen ?? "");
  const [fromAi, setFromAi] = useState(false);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("");
  const [error, setError] = useState<unknown>(null);
  const base = q.chapterId ? chapterPath(classCode, q.chapterId) : "";

  async function suggest() {
    setBusy(true); setError(null); setMsg("");
    try {
      const r = await post<{ note: string }>(`${base}/suggest-note`, { quizId: q.quizId, optionId: wrong!.id });
      setNote(r.note); setFromAi(true);
    } catch (e) { setError(e); } finally { setBusy(false); }
  }
  async function save(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true); setError(null);
    try {
      await post(`${base}/draft/quick-edit`, { kind: "quiz_note", quizId: q.quizId, optionId: wrong!.id, note });
      setMsg(t("insNoteSaved")); setFromAi(false); onSaved();
    } catch (err) { setError(err); } finally { setBusy(false); }
  }

  const rate = pct(q.correctRate);
  return (
    <li className="card ins-item">
      <p className="muted fine">{title(q.chapterId)} · <code>{q.quizId}</code></p>
      <p><strong lang="und">{q.item?.stem ?? q.quizId}</strong></p>
      <div className="bar" role="img" aria-label={`${t("correctRate", { pct: rate })}, ${t("attempts", { n: q.attempts })}`}><span style={{ width: `${rate}%` }} /></div>
      <p className="row fine">
        <span>{t("correctRate", { pct: rate })}</span>
        <span>{t("attempts", { n: q.attempts })}</span>
        {q.learners !== undefined && <span>{t("insLearners", { n: q.learners })}</span>}
        {q.tutorFirstRate !== undefined && <span>{t("insTutorFirst", { pct: pct(q.tutorFirstRate) })}</span>}
      </p>
      {q.mostChosenWrongOptionId && (wrong ? (
        <div className="ins-wrong">
          <p>{t("insWrongOption")} <strong>{wrong.id})</strong> <span lang="und">{wrong.text}</span></p>
          {teacher && q.chapterId ? (
            <form onSubmit={save}>
              <ErrorAlert error={error} />
              <Field id={`note-${q.chapterId}-${q.quizId}`} label={t("insNoteLabel")}>
                <textarea id={`note-${q.chapterId}-${q.quizId}`} maxLength={300} value={note} lang="und" onChange={(e) => { setNote(e.target.value); setMsg(""); }} />
              </Field>
              {fromAi && <p className="chip warn" role="note">{t("insAiDraft")}</p>}
              <div className="row">
                <button type="button" className="small" disabled={busy} onClick={() => void suggest()}>{busy ? t("mapRegenBusy") : t("insSuggestNote")}</button>
                <button className="primary small" disabled={busy || note === (wrong.ifChosen ?? "")}>{t("insSaveNote")}</button>
                <span role="status" className="muted"> {msg}</span>
              </div>
              <p className="hint">{t("insEditHint")}</p>
            </form>
          ) : wrong.ifChosen ? <p className="muted">{t("insNoteLabel")}: <span lang="und">{wrong.ifChosen}</span></p> : null}
        </div>
      ) : <p className="muted">{t("commonWrong", { id: q.mostChosenWrongOptionId })}</p>)}
    </li>
  );
}

function HelpTab({ classCode, data, title, reload }: { classCode: string; data: Insights; title: (id?: string) => string; reload: () => void }) {
  return (
    <>
      <section className="card" aria-labelledby="help-h">
        <h2 id="help-h">{t("insHelpTitle")}</h2>
        <p className="hint">{t("insHelpHint")}</p>
        {data.needHelp.length === 0 ? <p>{t("insHelpNone", { n: data.minGroup })}</p> : (
          <ul className="ins-list">
            {data.needHelp.map((g) => (
              <li key={`${g.kind}/${g.chapterId}/${g.itemId}`}>
                <strong>{t(g.kind === "quiz" ? "insGroupQuiz" : "insGroupCard", { n: g.learners })}</strong>
                <span lang="und"> {g.label ?? g.itemId}</span>
                <span className="muted fine"> · {title(g.chapterId)} · </span>
                <Link href={`/classes/${classCode}/chapters/${g.chapterId}?panel=review&tab=${g.kind === "quiz" ? "quiz" : "flashcards"}`}>{t("insOpenItem")}</Link>
              </li>
            ))}
          </ul>
        )}
      </section>
      <section aria-labelledby="qd">
        <h2 id="qd">{t("quizDifficulty")}</h2>
        {data.quizzes.length === 0 ? <div className="card"><p>{t("noQuizData")}</p></div> : (
          <ul className="plain">
            {[...data.quizzes].sort((a, b) => a.correctRate - b.correctRate).map((q) => (
              <QuizItem key={`${q.chapterId}/${q.quizId}`} classCode={classCode} q={q} title={title} onSaved={reload} />
            ))}
          </ul>
        )}
      </section>
    </>
  );
}

// ---------------------------------------------------------------- what is confusing

function ConfusingTab({ classCode, data, title, lang }: { classCode: string; data: Insights; title: (id?: string) => string; lang: string }) {
  const max = Math.max(1, ...data.flaggedSentences.map((f) => f.learners ?? f.count));
  return (
    <section className="card" aria-labelledby="conf-h">
      <h2 id="conf-h">{t("insConfusingTitle")}</h2>
      <p className="hint">{t("insConfusingHint")}</p>
      {data.flaggedSentences.length === 0 ? <p>{t("insConfusingNone", { n: data.minGroup })}</p> : (
        <ol className="ins-heat">
          {data.flaggedSentences.map((f) => {
            const n = f.learners ?? f.count;
            return (
              <li key={`${f.chapterId}/${f.sentenceId}`} style={{ ["--heat" as string]: String(n / max) }}>
                <p lang={lang} className="ins-sentence">{f.text ?? <code>{f.sentenceId}</code>}</p>
                <p className="row fine">
                  <span className="chip">{t("insFlaggedBy", { n })}</span>
                  <span className="muted">{title(f.chapterId)} · {f.sentenceId}</span>
                  {f.chapterId && <Link href={`/classes/${classCode}/chapters/${f.chapterId}?sentence=${f.sentenceId}`}>{t("insFixSentence")}</Link>}
                </p>
              </li>
            );
          })}
        </ol>
      )}
    </section>
  );
}

// ---------------------------------------------------------------- what did they ask

function QuestionCard({ classCode, q, onDone }: { classCode: string; q: Question; onDone: () => void }) {
  const teacher = useTeacher(classCode);
  const [text, setText] = useState("");
  const [fromAi, setFromAi] = useState(false);
  const [cites, setCites] = useState<string[]>(q.paragraphIds ?? []);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("");
  const [error, setError] = useState<unknown>(null);
  const [qaOpen, setQaOpen] = useState(false);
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
      setMsg(t("replySent")); setAnswer(text); setText(""); setFromAi(false); onDone();
    } catch (err) { setError(err); } finally { setBusy(false); }
  }
  async function addQa(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true); setError(null);
    try {
      await post(`${chapterPath(classCode, q.chapterId!)}/draft/quick-edit`, { kind: "qa_add", questions: [q.questionText, alt], answer, paragraphIds: cites });
      setMsg(t("insQaAdded")); setQaOpen(false); setAlt("");
    } catch (err) { setError(err); } finally { setBusy(false); }
  }

  return (
    <li className="card">
      <p><strong lang="und">{q.questionText}</strong></p>
      <p className="row fine"><span className={`chip ${q.replied ? "ok" : "warn"}`}>{q.replied ? t("replied") : t("waiting")}</span><span className="muted">{fmtWhen(q.occurredAt)}</span></p>
      {q.replyText && <p className="muted">{t("insYourReply")} <span lang="und">{q.replyText}</span></p>}
      <ErrorAlert error={error} />
      {teacher && (
        <form onSubmit={send}>
          <Field id={`r-${q.eventId}`} label={t("replyLabel")}>
            <textarea id={`r-${q.eventId}`} maxLength={1000} required value={text} lang="und" onChange={(e) => { setText(e.target.value); setMsg(""); }} />
          </Field>
          {fromAi && <p className="chip warn" role="note">{t("insAiDraft")}{cites.length ? ` · ${t("insCites", { ids: cites.join(", ") })}` : ""}</p>}
          <div className="row">
            {q.chapterId && <button type="button" className="small" disabled={busy} onClick={() => void suggest()}>{busy ? t("mapRegenBusy") : t("insSuggestReply")}</button>}
            <button className="primary small" disabled={busy || !text.trim()}>{t("sendReply")}</button>
            {q.chapterId && <button type="button" className="small" aria-expanded={qaOpen} onClick={() => { setQaOpen(!qaOpen); setAnswer((a) => a || text || q.replyText || ""); setTimeout(() => altRef.current?.focus(), 0); }}>{t("insAddQa")}</button>}
            <span role="status" className="muted"> {msg}</span>
          </div>
        </form>
      )}
      {teacher && qaOpen && (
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
      )}
    </li>
  );
}

function QuestionsTab({ classCode, data, title, reload }: { classCode: string; data: Insights; title: (id?: string) => string; reload: () => void }) {
  const groups = useMemo(() => {
    const m = new Map<string, { label: string; items: Question[] }>();
    for (const q of data.escalatedQuestions) {
      const para = q.paragraphIds?.[0];
      const key = `${q.chapterId ?? ""}/${para ?? ""}`;
      if (!m.has(key)) m.set(key, { label: `${title(q.chapterId)} · ${para ? t("insParagraph", { id: para }) : t("insNoParagraph")}`, items: [] });
      m.get(key)!.items.push(q);
    }
    // unanswered groups first, then the largest
    return [...m.entries()].sort(([, a], [, b]) => Number(b.items.some((q) => !q.replied)) - Number(a.items.some((q) => !q.replied)) || b.items.length - a.items.length);
  }, [data.escalatedQuestions, title]);
  const waiting = data.escalatedQuestions.filter((q) => !q.replied).length;
  return (
    <section aria-labelledby="in">
      <h2 id="in">{t("insAskedTitle")}</h2>
      <p className="hint">{t("insAskedHint", { n: waiting })}</p>
      {groups.length === 0 ? <div className="card"><p>{t("noQuestions")}</p></div> : groups.map(([key, g]) => (
        <section key={key} aria-label={g.label} className="ins-group">
          <h3>{g.label} <span className="muted fine">({g.items.length})</span></h3>
          <ul className="plain">{g.items.map((q) => <QuestionCard key={q.eventId} classCode={classCode} q={q} onDone={reload} />)}</ul>
        </section>
      ))}
    </section>
  );
}

// ---------------------------------------------------------------- page

export default function InsightsPage({ params }: { params: Promise<{ classCode: string }> }) {
  const { classCode } = use(params);
  // The tab lives in the URL (useSearchParams), which needs a Suspense boundary.
  return <Suspense fallback={<div className="page"><Loading /></div>}><InsightsView classCode={classCode} /></Suspense>;
}

function InsightsView({ classCode }: { classCode: string }) {
  const [data, setData] = useState<Insights | null>(null);
  const [error, setError] = useState<unknown>(null);
  const [chapters, setChapters] = useState<ChapterProject[]>([]);
  const [lang, setLang] = useState("und");
  const [tab, setTab] = useUrlParam<Tab>("tab", TABS, "help");
  const tabRefs = useRef<Record<string, HTMLButtonElement | null>>({});
  useEffect(() => {
    get<ChapterProject[]>(`/v1/classes/${classCode}/chapters`).then(setChapters).catch(() => setChapters([]));
    get<{ language: string }>(`/v1/classes/${classCode}`).then((c) => setLang(c.language)).catch(() => undefined);
  }, [classCode]);
  const load = useCallback(() => get<Insights>(`/v1/classes/${classCode}/insights`).then(setData).catch(setError), [classCode]);
  useEffect(() => { void load(); }, [load]);
  const title = useCallback((id?: string) => chapters.find((c) => c.chapterId === id)?.title ?? id ?? "", [chapters]);

  const counts: Record<Tab, number> = {
    help: data?.needHelp.length ?? 0,
    confusing: data?.flaggedSentences.length ?? 0,
    questions: data?.escalatedQuestions.filter((q) => !q.replied).length ?? 0,
  };
  const label: Record<Tab, string> = { help: t("insTabHelp"), confusing: t("insTabConfusing"), questions: t("insTabQuestions") };
  const onTabKey = (e: React.KeyboardEvent) => {
    const i = TABS.indexOf(tab);
    const next = e.key === "ArrowRight" ? TABS[(i + 1) % TABS.length] : e.key === "ArrowLeft" ? TABS[(i + TABS.length - 1) % TABS.length] : e.key === "Home" ? TABS[0] : e.key === "End" ? TABS[TABS.length - 1] : null;
    if (!next) return;
    e.preventDefault();
    setTab(next);
    tabRefs.current[next]?.focus();
  };

  return (
    <div className="page">
      <p><Link href={`/classes/${classCode}`}>{t("backToClass")}</Link></p>
      <h1>{t("insightsTitle")}</h1>
      <ErrorAlert error={error} />
      {!data ? <Loading /> : (
        <>
          <div className="ins-head">
            <section className="card ins-stat"><h2>{t("activeLearners")}</h2><p className="ins-big">{data.activeLearners}</p></section>
            <p className="info ins-floor" role="note">
              {t("insightsBasis")}. {t("insFloor", { n: data.minGroup })}
              {data.hiddenBelowFloor > 0 && <> {t("insHidden", { n: data.hiddenBelowFloor })}</>}
            </p>
          </div>
          <div role="tablist" aria-label={t("insightsTitle")} className="tabs" onKeyDown={onTabKey}>
            {TABS.map((x) => (
              <button key={x} ref={(el) => { tabRefs.current[x] = el; }} role="tab" id={`tab-${x}`} aria-selected={tab === x} aria-controls={`panel-${x}`} tabIndex={tab === x ? 0 : -1} onClick={() => setTab(x)}>
                {label[x]}{counts[x] > 0 && <span className="chip small-chip">{counts[x]}</span>}
              </button>
            ))}
          </div>
          <div role="tabpanel" id={`panel-${tab}`} aria-labelledby={`tab-${tab}`}>
            {tab === "help" && <HelpTab classCode={classCode} data={data} title={title} reload={load} />}
            {tab === "confusing" && <ConfusingTab classCode={classCode} data={data} title={title} lang={lang} />}
            {tab === "questions" && <QuestionsTab classCode={classCode} data={data} title={title} reload={load} />}
          </div>
        </>
      )}
    </div>
  );
}
