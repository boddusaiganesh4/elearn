"use client";

import Link from "next/link";
import { use, useCallback, useEffect, useState } from "react";
import { t } from "@/i18n";
import { ErrorAlert, Field, Loading } from "@/components/common";
import { get, post } from "@/lib/web/api";
import type { ChapterProject, Insights } from "@/lib/types";
import { classRoleOf, useMe } from "@/lib/web/me";

function Question({ classCode, q, onDone }: { classCode: string; q: Insights["escalatedQuestions"][number]; onDone: () => void }) {
  const [text, setText] = useState("");
  const [msg, setMsg] = useState("");
  const [error, setError] = useState<unknown>(null);
  const canReply = classRoleOf(useMe(), classCode) === "teacher";
  async function send(e: React.FormEvent) {
    e.preventDefault();
    try {
      await post(`/v1/classes/${classCode}/questions/${q.eventId}/reply`, { text });
      setMsg(t("replySent"));
      setText("");
      onDone();
    } catch (err) { setError(err); }
  }
  return (
    <li className="card">
      <p><strong lang="und">{q.questionText}</strong></p>
      <p className="row"><span className={`chip ${q.replied ? "ok" : "warn"}`}>{q.replied ? t("replied") : t("waiting")}</span><span className="muted">{new Date(q.occurredAt).toLocaleString()}</span></p>
      {canReply && <form onSubmit={send}>
        <ErrorAlert error={error} />
        <Field id={`r-${q.eventId}`} label={t("replyLabel")}><textarea id={`r-${q.eventId}`} maxLength={1000} required value={text} onChange={(e) => setText(e.target.value)} /></Field>
        <button className="primary" disabled={!text.trim()}>{t("sendReply")}</button>
        <span role="status" className="muted"> {msg}</span>
      </form>}
    </li>
  );
}

export default function InsightsPage({ params }: { params: Promise<{ classCode: string }> }) {
  const { classCode } = use(params);
  const [data, setData] = useState<Insights | null>(null);
  const [error, setError] = useState<unknown>(null);
  const [reviewChapter, setReviewChapter] = useState<string | null>(null);
  useEffect(() => {
    get<ChapterProject[]>(`/v1/classes/${classCode}/chapters`).then((l) => setReviewChapter(l.find((c) => c.draftRevision > 0)?.chapterId ?? null)).catch(() => setReviewChapter(null));
  }, [classCode]);
  const load = useCallback(() => get<Insights>(`/v1/classes/${classCode}/insights`).then(setData).catch(setError), [classCode]);
  useEffect(() => { void load(); }, [load]);

  return (
    <div className="page">
      <p><Link href={`/classes/${classCode}`}>{t("backToClass")}</Link></p>
      <h1>{t("insightsTitle")}</h1>
      <p className="info" role="note">{t("insightsBasis")}</p>
      <ErrorAlert error={error} />
      {!data ? <Loading /> : (
        <>
          <section className="card"><h2>{t("activeLearners")}</h2><p style={{ fontSize: "2rem", margin: 0 }}>{data.activeLearners}</p></section>
          <section className="card" aria-labelledby="qd">
            <h2 id="qd">{t("quizDifficulty")}</h2>
            {data.quizzes.length === 0 ? <p>{t("noQuizData")}</p> : (
              <ul style={{ listStyle: "none", padding: 0 }}>
                {data.quizzes.map((q) => {
                  const pct = Math.round(q.correctRate * 100);
                  return (
                    <li key={q.quizId} style={{ marginBottom: 12 }}>
                      <strong>{q.quizId}</strong>
                      <div className="bar" role="img" aria-label={`${t("correctRate", { pct })}, ${t("attempts", { n: q.attempts })}`}><span style={{ width: `${pct}%` }} /></div>
                      <span>{t("correctRate", { pct })}</span> · <span>{t("attempts", { n: q.attempts })}</span>
                      {q.mostChosenWrongOptionId && <span> · {t("commonWrong", { id: q.mostChosenWrongOptionId })}</span>}
                    </li>
                  );
                })}
              </ul>
            )}
          </section>
          <section className="card" aria-labelledby="fs">
            <h2 id="fs">{t("flaggedSentences")}</h2>
            {data.flaggedSentences.length === 0 ? <p>{t("noFlagged")}</p> : (
              <ul>
                {data.flaggedSentences.map((f) => (
                  <li key={f.sentenceId}>
                    <code>{f.sentenceId}</code> · {t("flaggedTimes", { n: f.count })} ·{" "}
                    <Link href={reviewChapter ? `/classes/${classCode}/chapters/${reviewChapter}?sentence=${f.sentenceId}` : `/classes/${classCode}`}>{t("openInReview")}</Link>
                  </li>
                ))}
              </ul>
            )}
          </section>
          <section aria-labelledby="in">
            <h2 id="in">{t("inbox")}</h2>
            {data.escalatedQuestions.length === 0 ? <div className="card"><p>{t("noQuestions")}</p></div> : (
              <ul style={{ listStyle: "none", padding: 0 }}>
                {data.escalatedQuestions.map((q) => <Question key={q.eventId} classCode={classCode} q={q} onDone={load} />)}
              </ul>
            )}
          </section>
        </>
      )}
    </div>
  );
}
