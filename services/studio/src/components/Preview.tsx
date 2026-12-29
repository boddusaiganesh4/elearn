"use client";

import { Fragment, useMemo, useState } from "react";
import { t } from "@/i18n";
import { FigureImage } from "@/components/FigureImage";
import { PageHead, useBook } from "@/components/PageViewer";
import { Empty, Rich, Segmented } from "@/components/tabs/kit";
import { FlipCard } from "@/components/tabs/Flashcards";
import { QuizTry } from "@/components/tabs/Quiz";
import { withEnglish } from "@/lib/web/english";
import { plainText } from "@/lib/web/markers";
import type { Draft } from "@/lib/types";
import "./preview.css";

/** "print" is the handout: pictures with their alt text and long description always visible, equations with their spoken form. */
type Mode = "reader" | "screen" | "low" | "print";
type Level = "source" | "standard" | "simple";
type Device = "phone" | "wide";
export type Section = "lesson" | "guide" | "glossary" | "quiz" | "cards" | "ask";

export function Lesson({ draft, mode, level }: { draft: Draft; mode: Mode; level: Level }) {
  const target = draft.content.targetLanguage;
  const eq = (id?: string) => draft.content.equations?.find((e) => e.id === id);
  const fig = (id?: string) => draft.content.figures?.find((f) => f.id === id);
  const textLang = level === "source" ? "en" : target;
  const book = useBook();
  const sections = byPage(draft.content);
  const title = level === "source" ? draft.content.title.source : draft.content.title.target;
  // Many chapters open with a heading that repeats the title; show it once.
  const first = draft.content.paragraphs[0];
  const titleRepeated = first?.kind === "heading" && plainText(first.sentences.map((s) => s[level]).join(" ")).trim() === title.trim();

  // The handout has its own page heading (h1), so headings sit one level higher and the title is not repeated.
  const print = mode === "print";
  const offset = print ? 1 : 2;
  return (
    <div className="reader">
      {mode === "low" && <p className="hint" role="note">{t("previewNoImages")}</p>}
      {!titleRepeated && !print && <h3 lang={textLang}>{title}</h3>}
      {sections.map(({ head, p }, i) => (
        <Fragment key={p?.id ?? `page-${head!.n}`}>
          {head && (book ? <PageHead page={head.n} /> : <p className="pg-head"><strong>{t("pageN", { p: head.label })}</strong></p>)}
          {head?.mode === "skip" && <p className="muted">{t("pageSkipped")}</p>}
          {p && render(p, i)}
        </Fragment>
      ))}
    </div>
  );

  function render(p: Draft["content"]["paragraphs"][number], i: number) {
        if (print && titleRepeated && i === 0) return null;
        const text = p.sentences.map((s) => s[level]).join(" ");
        if (p.kind === "heading") {
          const Tag = (`h${Math.min(6, (p.headingLevel ?? 2) + offset)}`) as "h3";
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
                {mode !== "print" && <details><summary>{t("previewLongDescription")}</summary><p lang={target}>{f?.longDescription}</p></details>}
              </>}
              {(mode === "screen" || mode === "print") && <p lang={target}>{f?.longDescription}</p>}
            </figure>
          );
        }
        return p.kind === "list_item"
          ? <ul key={p.id} id={`prev-${p.id}`}><li><Rich text={text} draft={draft} lang={textLang} /></li></ul>
          : <p key={p.id} id={`prev-${p.id}`}><Rich text={text} draft={draft} lang={textLang} /></p>;
  }
}

/** The paragraphs in order, each page's first one carrying its page; a page with no text still gets its own entry. */
function byPage({ paragraphs, pages }: Draft["content"]) {
  type Page = NonNullable<Draft["content"]["pages"]>[number];
  type Para = Draft["content"]["paragraphs"][number];
  if (!pages) return paragraphs.map((p) => ({ head: undefined as Page | undefined, p: p as Para | undefined }));
  return pages.flatMap((page) => {
    const mine = paragraphs.filter((p) => p.page === page.n);
    if (!mine.length) return [{ head: page as Page | undefined, p: undefined as Para | undefined }];
    return mine.map((p, i) => ({ head: (i === 0 ? page : undefined) as Page | undefined, p: p as Para | undefined }));
  });
}

export function Guide({ draft, top = 3 }: { draft: Draft; top?: 2 | 3 }) {
  const lang = draft.content.targetLanguage;
  const H = (`h${top}`) as "h3";
  const Sub = (`h${top + 1}`) as "h4";
  return (
    <div className="reader">
      <H>{t("tileSummary")}</H>
      <p><Rich text={draft.study.summary.text} draft={draft} lang={lang} /></p>
      {(draft.study.workedExamples ?? []).map((ex) => (
        <section key={ex.id}>
          <Sub lang={lang}>{plainText(ex.title)}</Sub>
          <ol>{ex.steps.map((s, i) => <li key={i}><Rich text={s} draft={draft} lang={lang} /></li>)}</ol>
        </section>
      ))}
      {(draft.study.comparisonTables ?? []).map((tb) => (
        <section key={tb.id} className="pv-table">
          <Sub lang={lang}>{plainText(tb.title)}</Sub>
          <table lang={lang}>
            <thead><tr>{tb.columns.map((c, i) => <th key={i} scope="col">{plainText(c)}</th>)}</tr></thead>
            <tbody>{tb.rows.map((r, i) => <tr key={i}>{r.map((c, j) => <td key={j}>{plainText(c)}</td>)}</tr>)}</tbody>
          </table>
        </section>
      ))}
    </div>
  );
}

/**
 * Preview as student, built from the approved text (what the teacher approved is what ships).
 * `title` puts the chapter's header on the screen, in its cover's colours (flow.css). `compact` is the small phone beside
 * the editor: no switches, and it follows `follow`, the part the teacher is working on.
 */
export function Preview({ draft, title, compact = false, follow, onSection }: { draft: Draft; title?: string; compact?: boolean; follow?: Section; onSection?: (s: Section) => void }) {
  const [mode, setMode] = useState<Mode>("reader");
  const [level, setLevel] = useState<Level>("standard");
  // One switch for the whole preview: the lesson and glossary terms in English (the stored original). The other parts only exist in the class language.
  const [english, setEnglish] = useState(false);
  const [device, setDevice] = useState<Device>("phone");
  const [picked, setPicked] = useState<{ section: Section; follow?: Section }>({ section: follow ?? "lesson", follow });
  // Moving to another part in the editor moves the phone there; until then a tap on the phone's own menu stays.
  if (picked.follow !== follow) setPicked({ section: follow ?? picked.section, follow });
  const section = picked.section;
  const setSection = (s: Section) => { setPicked({ section: s, follow }); onSection?.(s); };
  const en = useMemo(() => withEnglish(draft), [draft]);
  // In English, every part except the lesson reads from the English view of the draft; the lesson shows the English originals.
  const shown = english && en.available ? en.view : draft;
  const lang = shown.content.targetLanguage;
  const { quiz, flashcards } = shown.study;
  const other = section !== "lesson";

  return (
    <div className="pv">
      <h2 className="sr-only">{t("previewTitle")}</h2>
      {!compact && <div className="pv-controls">
        <Segmented label={t("previewMode")} value={mode} onChange={setMode}
          options={[["reader", t("previewReader")], ["screen", t("previewScreenReader")], ["low", t("previewLowBandwidth")]]} />
        <Segmented label={t("previewDevice")} value={device} onChange={setDevice}
          options={[["phone", t("previewPhone")], ["wide", t("previewWide")]]} />
        <button type="button" className="pv-english" aria-pressed={english} onClick={() => setEnglish(!english)}>{t("previewEnglish")}</button>
        {section === "lesson" && !english && (
          <Segmented label={t("previewLevel")} value={level} onChange={setLevel}
            options={[["source", t("levelSource")], ["standard", t("levelStandard")], ["simple", t("levelSimple")]]} />
        )}
      </div>}
      {!compact && <p className="pv-note">{t("previewApprox")}</p>}

      <div className={`pv-frame ${device}`}>
        {title && <div className="pv-head"><b lang={draft.content.targetLanguage}>{draft.content.title.target || title}</b></div>}
        <div className="pv-nav" role="group" aria-label={t("previewSections")}>
          {([["lesson", t("previewLesson")], ["guide", t("tileSummary")], ["glossary", t("tileGlossary")], ["quiz", t("tileQuiz")], ["cards", t("tileFlashcards")], ["ask", t("previewAsk")]] as [Section, string][]).map(([s, label]) => (
            <button type="button" key={s} aria-pressed={section === s} onClick={() => setSection(s)}>{label}</button>
          ))}
        </div>
        <div className="pv-screen" role="region" tabIndex={0} aria-label={t("previewTitle")}>
          {section === "lesson" && <Lesson draft={draft} mode={mode} level={english ? "source" : level} />}
          {english && other && <p className="hint" role="note">{!en.available ? t("previewEnglishMissing") : en.hidden ? t("previewEnglishSome", { n: en.hidden }) : t("previewEnglishNote")}</p>}
          {section === "guide" && <Guide draft={shown} />}
          {section === "glossary" && (
            <>
              <h3>{t("tileGlossary")}</h3>
              <dl className="pv-terms">
                {shown.glossary.terms.map((g) => (
                  <div key={g.id}>
                    <dt>{english
                      ? <><span lang="en">{g.en}</span> <span lang={draft.content.targetLanguage} className="muted">({g.localized})</span></>
                      : <><span lang={lang}>{g.localized}</span> <span lang="en" className="muted">({g.en})</span></>}</dt>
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
              {quiz.length === 0 ? <Empty>{t("noQuiz")}</Empty> : <ol className="pv-quiz">{quiz.map((q) => <li key={q.id}><QuizTry item={q} draft={shown} lang={lang} /></li>)}</ol>}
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
              {shown.qa.items.length === 0 ? <Empty>{t("noQa")}</Empty> : shown.qa.items.map((x) => (
                <details className="pv-qa" key={x.id}>
                  <summary lang={lang}>{x.questions[0]}</summary>
                  <p><Rich text={x.answer} draft={shown} lang={lang} /></p>
                </details>
              ))}
            </>
          )}
        </div>
      </div>
    </div>
  );
}
