"use client";

import { useState } from "react";
import { t } from "@/i18n";
import type { EditorProps } from "@/components/editors";
import { Icon } from "@/components/icons";
import { ParagraphPicker } from "@/components/ParagraphPicker";
import { Empty, ListDetail, Rich, Segmented, Text, Toolbar, useSelected } from "@/components/tabs/kit";
import { plainText } from "@/lib/web/markers";
import type { Draft, QuizItem } from "@/lib/types";

/** One question as a learner meets it: choose, see what that choice earns, ask for a hint. Nothing is saved. */
export function QuizTry({ item, draft, lang }: { item: QuizItem; draft: Draft; lang: string }) {
  const [chosen, setChosen] = useState("");
  const [hint, setHint] = useState(false);
  const option = item.options.find((o) => o.id === chosen);
  const right = chosen === item.correctOptionId;
  return (
    <div className="quiz-try">
      <p className="quiz-stem"><Rich text={item.stem} draft={draft} lang={lang} /></p>
      <ul>
        {item.options.map((o) => (
          <li key={o.id}>
            <button type="button" aria-pressed={chosen === o.id} className={chosen === o.id ? (right ? "right" : "wrong") : undefined} onClick={() => setChosen(o.id)}>
              <span className="quiz-letter">{o.id.toUpperCase()}</span><span lang={lang}>{plainText(o.text)}</span>
            </button>
          </li>
        ))}
      </ul>
      <div role="status">
        {option && (
          <div className={`quiz-result ${right ? "right" : "wrong"}`}>
            <p><strong><Icon name={right ? "tick" : "alert"} size={16} /> {right ? t("quizRight") : t("quizWrong")}</strong></p>
            {option.ifChosen && <p lang={lang}>{plainText(option.ifChosen)}</p>}
            {right && item.explanation && <p><Rich text={item.explanation} draft={draft} lang={lang} /></p>}
          </div>
        )}
      </div>
      <div className="row">
        {item.hint && !right && <button type="button" className="small" aria-expanded={hint} onClick={() => setHint(!hint)}>{t("quizShowHint")}</button>}
        {chosen && <button type="button" className="small" onClick={() => { setChosen(""); setHint(false); }}>{t("quizAgain")}</button>}
      </div>
      {hint && !right && <p className="quiz-hint" lang={lang}>{plainText(item.hint)}</p>}
    </div>
  );
}

export function QuizEditor({ draft, update, readOnly }: EditorProps) {
  const lang = draft.content.targetLanguage;
  const quiz = draft.study.quiz;
  const [view, setView] = useState<"answers" | "try">("answers");
  const [selected, select] = useSelected(quiz.map((x) => x.id));
  const i = quiz.findIndex((x) => x.id === selected);
  const q = quiz[i];
  if (!q) return <Empty>{t("noQuiz")}</Empty>;

  return (
    <div className="tb">
      <Toolbar summary={t("quizCounts", { n: quiz.length })}>
        <Segmented label={t("quizView")} value={view} onChange={setView}
          options={[["answers", readOnly ? t("quizAnswers") : t("quizEdit")], ["try", t("quizTry")]]} />
      </Toolbar>
      <ListDetail label={t("tileQuiz")} noun={t("nounQuestion")} selected={selected} onSelect={select}
        entries={quiz.map((x) => ({
          id: x.id,
          title: <span lang={lang}>{plainText(x.stem) || t("emptyValue")}</span>,
          sub: t("optionCount", { n: x.options.length }),
          mark: x.paragraphIds.length ? undefined : <span className="ld-mark warn" title={t("mapNoCitation")}><Icon name="alert" size={14} /><span className="sr-only">{t("mapNoCitation")}</span></span>,
        }))}>
        <article className="ld-card" key={q.id} aria-label={t("quizStem")}>
          {view === "try" ? <QuizTry key={q.id} item={q} draft={draft} lang={lang} /> : (
            <>
              <Text id="q-s" label={t("quizStem")} multiline lang={lang} draft={draft} readOnly={readOnly} value={q.stem} onChange={(v) => update((d) => { d.study.quiz[i].stem = v; })} />
              <fieldset className="quiz-options">
                <legend className="fx-label">{readOnly ? t("quizOptions") : t("quizMarkCorrect")}</legend>
                {q.options.map((o, j) => {
                  const correct = o.id === q.correctOptionId;
                  const letter = o.id.toUpperCase();
                  return (
                    <div key={o.id} className={`quiz-option${correct ? " correct" : ""}`}>
                      <div className="quiz-option-head">
                        {readOnly ? <span className="quiz-letter">{letter}</span> : (
                          <label className="quiz-pick">
                            <input type="radio" name={`correct-${q.id}`} checked={correct} onChange={() => update((d) => { d.study.quiz[i].correctOptionId = o.id; })} />
                            <span className="quiz-letter">{letter}</span>
                            <span className="sr-only">{t("quizCorrectFor", { id: letter })}</span>
                          </label>
                        )}
                        {readOnly ? <span className="quiz-text" lang={lang}>{plainText(o.text)}</span>
                          : <input lang={lang} aria-label={t("quizOption", { id: letter })} value={o.text} onChange={(e) => update((d) => { d.study.quiz[i].options[j].text = e.target.value; })} />}
                        {correct && <span className="chip ok"><Icon name="tick" size={14} /> {t("quizCorrectChip")}</span>}
                      </div>
                      {(!readOnly || o.ifChosen) && <Text id={`q-f-${o.id}`} label={t("quizIfChosen")} multiline lang={lang} readOnly={readOnly} value={o.ifChosen ?? ""} onChange={(v) => update((d) => { d.study.quiz[i].options[j].ifChosen = v; })} />}
                    </div>
                  );
                })}
              </fieldset>
              <Text id="q-h" label={t("quizHint")} lang={lang} readOnly={readOnly} value={q.hint} onChange={(v) => update((d) => { d.study.quiz[i].hint = v; })} />
              <Text id="q-x" label={t("quizExplanation")} multiline lang={lang} draft={draft} readOnly={readOnly} value={q.explanation} onChange={(v) => update((d) => { d.study.quiz[i].explanation = v; })} />
              <ParagraphPicker id="q-p" value={q.paragraphIds} paragraphs={draft.content.paragraphs} language={lang} disabled={readOnly} onChange={(v) => update((d) => { d.study.quiz[i].paragraphIds = v; })} />
            </>
          )}
        </article>
      </ListDetail>
    </div>
  );
}
