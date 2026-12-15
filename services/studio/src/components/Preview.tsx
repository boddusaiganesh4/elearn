"use client";

import { useState } from "react";
import { t } from "@/i18n";
import { FigureImage } from "@/components/FigureImage";
import { Empty, Rich, Segmented } from "@/components/tabs/kit";
import { FlipCard } from "@/components/tabs/Flashcards";
import { QuizTry } from "@/components/tabs/Quiz";
import { plainText } from "@/lib/web/markers";
import type { Draft } from "@/lib/types";
import "./preview.css";

type Mode = "reader" | "screen" | "low";
type Level = "source" | "standard" | "simple";
type Device = "phone" | "wide";
type Section = "lesson" | "guide" | "glossary" | "quiz" | "cards" | "ask";

function Lesson({ draft, mode, level }: { draft: Draft; mode: Mode; level: Level }) {
  const target = draft.content.targetLanguage;
  const eq = (id?: string) => draft.content.equations?.find((e) => e.id === id);
  const fig = (id?: string) => draft.content.figures?.find((f) => f.id === id);
  const textLang = level === "source" ? "en" : target;
  const title = level === "source" ? draft.content.title.source : draft.content.title.target;
  // Many chapters open with a heading that repeats the title; show it once.
  const first = draft.content.paragraphs[0];
  const titleRepeated = first?.kind === "heading" && plainText(first.sentences.map((s) => s[level]).join(" ")).trim() === title.trim();

  return (
    <div className="reader">
      {mode === "low" && <p className="hint" role="note">{t("previewNoImages")}</p>}
      {!titleRepeated && <h3 lang={textLang}>{title}</h3>}
      {draft.content.paragraphs.map((p) => {
        const text = p.sentences.map((s) => s[level]).join(" ");
        if (p.kind === "heading") {
          const Tag = (`h${Math.min(6, (p.headingLevel ?? 2) + 2)}`) as "h3";
          return <Tag key={p.id} id={`prev-${p.id}`}><Rich text={text} draft={draft} lang={textLang} /></Tag>;
        }
        if (p.kind === "equation") {
          const e = eq(p.equationId);
          const spoken = e?.spoken.join(" ") ?? plainText(text);
          return (
            <div key={p.id} id={`prev-${p.id}`}>
              {mode === "screen" ? <p lang={target}><strong>{t("equation")}:</strong> {spoken}</p> : (
                <div role="math" aria-label={spoken}>
                  <code>{e?.latex}</code>
                  <ol lang={target}>{e?.spoken.map((s, i) => <li key={i}>{s}</li>)}</ol>
                </div>
              )}
            </div>
          );
        }
        if (p.kind === "figure") {
          const f = fig(p.figureId);
          return (
            <figure key={p.id} id={`prev-${p.id}`}>
              <p><Rich text={text} draft={draft} lang={textLang} /></p>
              {mode === "low" ? <p className="muted">[{t("figure")}] <span lang={target}>{f?.alt}</span></p> : <>
                <FigureImage id={p.figureId} alt={f?.alt ?? ""} lang={target} />
                <details><summary>{t("previewLongDescription")}</summary><p lang={target}>{f?.longDescription}</p></details>
              </>}
              {mode === "screen" && <p lang={target}>{f?.longDescription}</p>}
            </figure>
          );
        }
        return p.kind === "list_item"
          ? <ul key={p.id} id={`prev-${p.id}`}><li><Rich text={text} draft={draft} lang={textLang} /></li></ul>
          : <p key={p.id} id={`prev-${p.id}`}><Rich text={text} draft={draft} lang={textLang} /></p>;
      })}
    </div>
  );
}

function Guide({ draft }: { draft: Draft }) {
  const lang = draft.content.targetLanguage;
  return (
    <div className="reader">
      <h3>{t("tileSummary")}</h3>
      <p><Rich text={draft.study.summary.text} draft={draft} lang={lang} /></p>
      {(draft.study.workedExamples ?? []).map((ex) => (
        <section key={ex.id}>
          <h4 lang={lang}>{plainText(ex.title)}</h4>
          <ol>{ex.steps.map((s, i) => <li key={i}><Rich text={s} draft={draft} lang={lang} /></li>)}</ol>
        </section>
      ))}
      {(draft.study.comparisonTables ?? []).map((tb) => (
        <section key={tb.id} className="pv-table">
          <h4 lang={lang}>{plainText(tb.title)}</h4>
          <table lang={lang}>
            <thead><tr>{tb.columns.map((c, i) => <th key={i} scope="col">{plainText(c)}</th>)}</tr></thead>
            <tbody>{tb.rows.map((r, i) => <tr key={i}>{r.map((c, j) => <td key={j}>{plainText(c)}</td>)}</tr>)}</tbody>
          </table>
        </section>
      ))}
    </div>
  );
}

/** Preview as student, built from the approved text (what the teacher approved is what ships). */
export function Preview({ draft }: { draft: Draft }) {
  const [mode, setMode] = useState<Mode>("reader");
  const [level, setLevel] = useState<Level>("standard");
  const [device, setDevice] = useState<Device>("phone");
  const [section, setSection] = useState<Section>("lesson");
  const lang = draft.content.targetLanguage;
  const { quiz, flashcards } = draft.study;

  return (
    <div className="pv">
      <h2 className="sr-only">{t("previewTitle")}</h2>
      <div className="pv-controls">
        <Segmented label={t("previewMode")} value={mode} onChange={setMode}
          options={[["reader", t("previewReader")], ["screen", t("previewScreenReader")], ["low", t("previewLowBandwidth")]]} />
        <Segmented label={t("previewDevice")} value={device} onChange={setDevice}
          options={[["phone", t("previewPhone")], ["wide", t("previewWide")]]} />
        {section === "lesson" && (
          <Segmented label={t("previewLevel")} value={level} onChange={setLevel}
            options={[["source", t("levelSource")], ["standard", t("levelStandard")], ["simple", t("levelSimple")]]} />
        )}
      </div>
      <p className="pv-note">{t("previewApprox")}</p>

      <div className={`pv-frame ${device}`}>
        <div className="pv-nav" role="group" aria-label={t("previewSections")}>
          {([["lesson", t("previewLesson")], ["guide", t("tileSummary")], ["glossary", t("tileGlossary")], ["quiz", t("tileQuiz")], ["cards", t("tileFlashcards")], ["ask", t("previewAsk")]] as [Section, string][]).map(([s, label]) => (
            <button type="button" key={s} aria-pressed={section === s} onClick={() => setSection(s)}>{label}</button>
          ))}
        </div>
        <div className="pv-screen" role="region" tabIndex={0} aria-label={t("previewTitle")}>
          {section === "lesson" && <Lesson draft={draft} mode={mode} level={level} />}
          {section === "guide" && <Guide draft={draft} />}
          {section === "glossary" && (
            <>
              <h3>{t("tileGlossary")}</h3>
              <dl className="pv-terms">
                {draft.glossary.terms.map((g) => (
                  <div key={g.id}>
                    <dt><span lang={lang}>{g.localized}</span> <span lang="en" className="muted">({g.en})</span></dt>
                    <dd lang={lang}>{g.definition}</dd>
                    {g.example && <dd lang={lang} className="muted">{g.example}</dd>}
                  </div>
                ))}
              </dl>
            </>
          )}
          {section === "quiz" && (
            <>
              <h3>{t("tileQuiz")}</h3>
              {quiz.length === 0 ? <Empty>{t("noQuiz")}</Empty> : <ol className="pv-quiz">{quiz.map((q) => <li key={q.id}><QuizTry item={q} draft={draft} lang={lang} /></li>)}</ol>}
            </>
          )}
          {section === "cards" && (
            <>
              <h3>{t("tileFlashcards")}</h3>
              {flashcards.length === 0 ? <Empty>{t("noCards")}</Empty> : <div className="pv-cards">{flashcards.map((c) => <FlipCard key={c.id} card={c} lang={lang} />)}</div>}
            </>
          )}
          {section === "ask" && (
            <>
              <h3>{t("previewAsk")}</h3>
              {draft.qa.items.length === 0 ? <Empty>{t("noQa")}</Empty> : draft.qa.items.map((x) => (
                <details className="pv-qa" key={x.id}>
                  <summary lang={lang}>{x.questions[0]}</summary>
                  <p><Rich text={x.answer} draft={draft} lang={lang} /></p>
                </details>
              ))}
            </>
          )}
        </div>
      </div>
    </div>
  );
}
