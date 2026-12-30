"use client";

/** What the class insights page and the Messages page share about a student's question. */
import { useEffect, useRef, useState } from "react";
import { ErrorAlert, Field } from "@/components/common";
import { t } from "@/i18n";
import { chapterPath, post } from "@/lib/web/api";

/** A follow-up from the learner app carries the message it answers as its first line: ↩ “…”. */
export function splitQuote(text: string): { quoted?: string; body: string } {
  const m = /^↩ “(.*)”\n([\s\S]+)$/.exec(text);
  return m ? { quoted: m[1], body: m[2] } : { body: text };
}

/** Keeps a question and its answer in the chapter, so other students find it in Ask. */
export function QaForm({ classCode, chapterId, id, question, initialAnswer, initialCites, onSaved }: {
  classCode: string;
  chapterId: string;
  /** Makes the field ids unique. */
  id: string;
  question: string;
  initialAnswer: string;
  initialCites: string[];
  onSaved: () => void;
}) {
  const [alt, setAlt] = useState("");
  const [answer, setAnswer] = useState(initialAnswer);
  const [cites, setCites] = useState(initialCites);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const altRef = useRef<HTMLInputElement>(null);
  useEffect(() => { altRef.current?.focus(); }, []);

  async function save(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true); setError(null);
    try {
      await post(`${chapterPath(classCode, chapterId)}/draft/quick-edit`, { kind: "qa_add", questions: [question, alt], answer, paragraphIds: cites });
      onSaved();
    } catch (err) { setError(err); setBusy(false); }
  }

  return (
    <form className="ins-qa" onSubmit={save} aria-label={t("insAddQa")}>
      <p className="hint">{t("insQaHelp")}</p>
      <ErrorAlert error={error} />
      <Field id={`alt-${id}`} label={t("insQaAlt")}><input ref={altRef} id={`alt-${id}`} required maxLength={500} lang="und" value={alt} onChange={(e) => setAlt(e.target.value)} /></Field>
      <Field id={`ans-${id}`} label={t("insQaAnswer")}><textarea id={`ans-${id}`} required maxLength={1000} lang="und" value={answer} onChange={(e) => setAnswer(e.target.value)} /></Field>
      <Field id={`cit-${id}`} label={t("insQaCites")}>
        <input id={`cit-${id}`} required value={cites.join(", ")} onChange={(e) => setCites(e.target.value.split(/[\s,]+/).filter(Boolean))} placeholder="p002, p003" />
      </Field>
      <button className="primary small" disabled={busy || !alt.trim() || !answer.trim() || !cites.length}>{t("insQaSave")}</button>
      <p className="hint">{t("insEditHint")}</p>
    </form>
  );
}
