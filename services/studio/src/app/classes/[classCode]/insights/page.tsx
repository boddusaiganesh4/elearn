"use client";

import Link from "next/link";
import { Suspense, use, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Blank } from "@/components/Blank";
import { Icon } from "@/components/icons";
import { StatCards } from "@/components/StatCards";
import { Breadcrumb, Pagination, Tabs, usePaged } from "@/components/ui";
import { plainText } from "@/lib/web/markers";
import { t } from "@/i18n";
import { ErrorAlert, Field, Loading, fmtWhen } from "@/components/common";
import { chapterPath, get, post } from "@/lib/web/api";
import type { ChapterProject, Insights } from "@/lib/types";
import { classRoleOf, useMe } from "@/lib/web/me";
import { useUrlParam } from "@/lib/web/urlState";
import { shortId } from "@/lib/web/labels";
import "../../../pages.css";

/**
 * Insights v2 (plan 5.3): three questions, one tab each. Every learner count comes from the server already filtered by the
 * privacy floor; this page never sees a learner id.
 */
const TABS = ["help", "confusing", "questions"] as const;
type Tab = (typeof TABS)[number];
type Quiz = Insights["quizzes"][number];
type Question = Insights["escalatedQuestions"][number];

const pct = (x: number) => Math.round(x * 100);
/** Insights lists are worked through from the top, so a short page keeps each one readable. */
const PER_PAGE = 10;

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
      <div className="ins-item-top">
        <div>
          <p className="muted fine">{title(q.chapterId)} · <code>{q.quizId}</code></p>
          <p><strong lang="und">{q.item?.stem ?? q.quizId}</strong></p>
        </div>
        <p className={`ins-score ${rate < 40 ? "low" : rate < 70 ? "mid" : ""}`} aria-hidden="true">{rate}%</p>
      </div>
      <div className={`bar ${rate < 40 ? "low" : rate < 70 ? "mid" : ""}`} role="img" aria-label={`${t("correctRate", { pct: rate })}, ${t("attempts", { n: q.attempts })}`}><span style={{ width: `${rate}%` }} /></div>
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
            <details className="ins-note">
            <summary>{wrong.ifChosen ? t("insEditNote") : t("insAddNote")}</summary>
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
            </details>
          ) : wrong.ifChosen ? <p className="muted">{t("insNoteLabel")}: <span lang="und">{wrong.ifChosen}</span></p> : null}
        </div>
      ) : <p className="muted">{t("commonWrong", { id: q.mostChosenWrongOptionId })}</p>)}
    </li>
  );
}

function HelpTab({ classCode, data, title, reload }: { classCode: string; data: Insights; title: (id?: string) => string; reload: () => void }) {
  const groups = usePaged(data.needHelp, PER_PAGE);
  const quizzes = usePaged([...data.quizzes].sort((a, b) => a.correctRate - b.correctRate), PER_PAGE);
  return (
    <div className="ins-cols">
      <section className="card" aria-labelledby="help-h">
        <h2 id="help-h">{t("insHelpTitle")}</h2>
        <p className="hint">{t("insHelpHint")}</p>
        {data.needHelp.length === 0 ? <Blank icon="people" title={t("insHelpEmpty")}><p>{t("insHelpNone", { n: data.minGroup })}</p></Blank> : (
          <ul className="ins-rows">
            {groups.visible.map((g) => (
              <li key={`${g.kind}/${g.chapterId}/${g.itemId}`}>
                <span className="ins-kind" aria-hidden="true"><Icon name={g.kind === "quiz" ? "help" : "card"} size={20} /></span>
                <div>
                  <strong>{t(g.kind === "quiz" ? "insGroupQuiz" : "insGroupCard", { n: g.learners })}</strong>
                  <span lang="und">{plainText(g.label ?? g.itemId)}</span>
                  <span className="muted fine">{title(g.chapterId)}</span>
                </div>
                <Link className="btn small" href={`/classes/${classCode}/chapters/${g.chapterId}?panel=review&tab=${g.kind === "quiz" ? "quiz" : "flashcards"}`}>{t("insOpenItem")}</Link>
              </li>
            ))}
          </ul>
        )}
        <Pagination label={t("insHelpTitle")} page={groups.page} pageSize={PER_PAGE} total={data.needHelp.length} onPage={groups.setPage} />
      </section>
      <section aria-labelledby="qd" className={data.quizzes.length === 0 ? "card" : undefined}>
        <h2 id="qd">{t("quizDifficulty")}</h2>
        <p className="hint">{t("quizDifficultyHint")}</p>
        {data.quizzes.length === 0 ? <Blank icon="analytics" title={t("noQuizData")}><p>{t("quizEmptyHelp", { n: data.minGroup })}</p></Blank> : (
          <ul className="plain">
            {quizzes.visible.map((q) => (
              <QuizItem key={`${q.chapterId}/${q.quizId}`} classCode={classCode} q={q} title={title} onSaved={reload} />
            ))}
          </ul>
        )}
        <Pagination label={t("quizDifficulty")} page={quizzes.page} pageSize={PER_PAGE} total={data.quizzes.length} onPage={quizzes.setPage} />
      </section>
    </div>
  );
}

// ---------------------------------------------------------------- what is confusing

function ConfusingTab({ classCode, data, title, lang }: { classCode: string; data: Insights; title: (id?: string) => string; lang: string }) {
  const max = Math.max(1, ...data.flaggedSentences.map((f) => f.learners ?? f.count));
  const sentences = usePaged(data.flaggedSentences, PER_PAGE);
  return (
    <section className="card" aria-labelledby="conf-h">
      <h2 id="conf-h">{t("insConfusingTitle")}</h2>
      <p className="hint">{t("insConfusingHint")}</p>
      {data.flaggedSentences.length === 0 ? <Blank icon="flag" title={t("insConfusingEmpty")}><p>{t("insConfusingNone", { n: data.minGroup })}</p></Blank> : (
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
      )}
      <Pagination label={t("insConfusingTitle")} page={sentences.page} pageSize={PER_PAGE} total={data.flaggedSentences.length} onPage={sentences.setPage} />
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
      {teacher && !open && (
        <button type="button" className="small" aria-expanded="false" onClick={() => { setOpen(true); setTimeout(() => replyRef.current?.focus(), 0); }}>
          {q.replied ? t("replyAgain") : t("reply")}<span className="sr-only">: {q.questionText}</span>
        </button>
      )}
      {teacher && open && (
        <form onSubmit={send}>
          <Field id={`r-${q.eventId}`} label={t("replyLabel")}>
            <textarea ref={replyRef} id={`r-${q.eventId}`} maxLength={1000} required value={text} lang="und" onChange={(e) => { setText(e.target.value); setMsg(""); }} />
          </Field>
          {fromAi && <p className="chip warn" role="note">{t("insAiDraft")}{cites.length ? ` · ${t("insCites", { ids: shortId(cites.join(", ")) })}` : ""}</p>}
          <div className="row">
            {q.chapterId && <button type="button" className="small" disabled={busy} onClick={() => void suggest()}>{busy ? t("mapRegenBusy") : t("insSuggestReply")}</button>}
            <button className="primary small" disabled={busy || !text.trim()}>{t("sendReply")}</button>
            {q.chapterId && <button type="button" className="small" aria-expanded={qaOpen} onClick={() => { setQaOpen(!qaOpen); setAnswer((a) => a || text || q.replyText || ""); setTimeout(() => altRef.current?.focus(), 0); }}>{t("insAddQa")}</button>}
            <button type="button" className="small ghost" onClick={() => { setOpen(false); setQaOpen(false); }}>{t("close")}</button>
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
      if (!m.has(key)) m.set(key, { label: `${title(q.chapterId)} · ${para ? t("insParagraph", { id: shortId(para) }) : t("insNoParagraph")}`, items: [] });
      m.get(key)!.items.push(q);
    }
    // unanswered groups first, then the largest
    return [...m.entries()].sort(([, a], [, b]) => Number(b.items.some((q) => !q.replied)) - Number(a.items.some((q) => !q.replied)) || b.items.length - a.items.length);
  }, [data.escalatedQuestions, title]);
  const waiting = data.escalatedQuestions.filter((q) => !q.replied).length;
  const paged = usePaged(groups, PER_PAGE);
  return (
    <section aria-labelledby="in">
      <h2 id="in">{t("insAskedTitle")}</h2>
      <p className="hint">{t("insAskedHint", { n: waiting })}</p>
      {groups.length === 0 ? <div className="card"><Blank icon="chat" title={t("noQuestions")}><p>{t("questionsEmptyHelp")}</p></Blank></div> : paged.visible.map(([key, g]) => (
        <section key={key} aria-label={g.label} className="ins-group">
          <h3>{g.label} <span className="muted fine">({g.items.length})</span></h3>
          <ul className="plain">{g.items.map((q) => <QuestionCard key={q.eventId} classCode={classCode} q={q} onDone={reload} />)}</ul>
        </section>
      ))}
      <Pagination label={t("insAskedTitle")} page={paged.page} pageSize={PER_PAGE} total={groups.length} onPage={paged.setPage} />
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
  const [className, setClassName] = useState(classCode);
  const [tab, setTab] = useUrlParam<Tab>("tab", TABS, "help");
  useEffect(() => {
    get<ChapterProject[]>(`/v1/classes/${classCode}/chapters`).then(setChapters).catch(() => setChapters([]));
    get<{ language: string; name: string }>(`/v1/classes/${classCode}`).then((c) => { setLang(c.language); setClassName(c.name); }).catch(() => undefined);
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
  // Nothing at all has come back yet: say how data gets here instead of showing only empty lists.
  const quiet = !!data && data.activeLearners === 0 && !data.needHelp.length && !data.quizzes.length && !data.flaggedSentences.length && !data.escalatedQuestions.length;
  return (
    <div className="page ins-page">
      <Breadcrumb items={[{ href: "/", label: t("navClasses") }, { href: `/classes/${classCode}`, label: className }, { label: t("insightsTitle") }]} />
      <header className="page-head hero">
        <div>
          <h1>{t("insightsTitle")}</h1>
          <p className="muted">{className} · {t("insightsBasis")}</p>
        </div>
        {data && (
          <div className="hero-side">
            <StatCards label={t("summary")} stats={[
              { icon: "people", value: data.activeLearners, label: t("activeLearners") },
              { icon: "chat", value: counts.questions, label: t("statQuestions") },
              { icon: "flag", value: counts.confusing, label: t("statConfusing") },
              { icon: "clock", value: counts.help, label: t("statStuck") },
            ]} />
          </div>
        )}
      </header>
      <ErrorAlert error={error} />
      {!data ? <Loading /> : (
        <>
          <p className="ins-floor" role="note">
            <Icon name="shield" size={18} />
            <span>{t("insFloor", { n: data.minGroup })}{data.hiddenBelowFloor > 0 && <> {t("insHidden", { n: data.hiddenBelowFloor })}</>}</span>
          </p>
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
          <Tabs label={t("insightsTitle")} idBase="ins" value={tab} onChange={setTab}
            tabs={TABS.map((x) => ({ id: x, label: label[x], count: counts[x] || undefined }))} />
          <div role="tabpanel" id="ins-panel" aria-labelledby={`ins-tab-${tab}`}>
            {tab === "help" && <HelpTab classCode={classCode} data={data} title={title} reload={load} />}
            {tab === "confusing" && <ConfusingTab classCode={classCode} data={data} title={title} lang={lang} />}
            {tab === "questions" && <QuestionsTab classCode={classCode} data={data} title={title} reload={load} />}
          </div>
        </>
      )}
    </div>
  );
}
