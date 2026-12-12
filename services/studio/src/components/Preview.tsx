"use client";

import { useState } from "react";
import { t } from "@/i18n";
import { plainText, splitMarkers } from "@/lib/web/markers";
import type { Draft } from "@/lib/types";

type Mode = "reader" | "screen" | "low";
type Level = "source" | "standard" | "simple";

function Marked({ text, draft, lang }: { text: string; draft: Draft; lang: string }) {
  return (
    <span lang={lang}>
      {splitMarkers(text).map((p, i) => {
        const term = p.termId ? draft.glossary.terms.find((x) => x.id === p.termId) : undefined;
        return term ? <span className="term" key={i} title={term.definition}>{p.text}</span> : <span key={i}>{p.text}</span>;
      })}
    </span>
  );
}

/** Preview as student, built from the approved text (what the teacher approved is what ships). */
export function Preview({ draft }: { draft: Draft }) {
  const [mode, setMode] = useState<Mode>("reader");
  const [level, setLevel] = useState<Level>("standard");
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
      <h2>{t("previewTitle")}</h2>
      <div className="row" role="group" aria-label={t("previewMode")}>
        {([["reader", t("previewReader")], ["screen", t("previewScreenReader")], ["low", t("previewLowBandwidth")]] as [Mode, string][]).map(([m, label]) => (
          <button key={m} aria-pressed={mode === m} className={mode === m ? "chip sel" : "chip"} style={{ minHeight: 32 }} onClick={() => setMode(m)}>{label}</button>
        ))}
      </div>
      <div className="row" role="group" aria-label={t("previewLevel")} style={{ marginTop: 8 }}>
        {([["source", t("levelSource")], ["standard", t("levelStandard")], ["simple", t("levelSimple")]] as [Level, string][]).map(([l, label]) => (
          <button key={l} aria-pressed={level === l} className={level === l ? "chip sel" : "chip"} style={{ minHeight: 32 }} onClick={() => setLevel(l)}>{label}</button>
        ))}
      </div>
      {mode === "low" && <p className="hint" role="note">{t("previewNoImages")}</p>}
      {!titleRepeated && <h3 lang={textLang}>{title}</h3>}
      {draft.content.paragraphs.map((p) => {
        const text = p.sentences.map((s) => s[level]).join(" ");
        if (p.kind === "heading") {
          const Tag = (`h${Math.min(6, (p.headingLevel ?? 2) + 2)}`) as "h3";
          return <Tag key={p.id} id={`prev-${p.id}`}><Marked text={text} draft={draft} lang={textLang} /></Tag>;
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
            <figure key={p.id} id={`prev-${p.id}`} style={{ margin: "12px 0" }}>
              {mode === "low" ? <p className="muted">[{t("figure")}] <span lang={target}>{f?.alt}</span></p> : <>
                <figcaption lang={target}><strong>{t("figure")}:</strong> {f?.alt}</figcaption>
                <details><summary>Long description</summary><p lang={target}>{f?.longDescription}</p></details>
              </>}
              {mode === "screen" && <p lang={target}>{f?.longDescription}</p>}
            </figure>
          );
        }
        return p.kind === "list_item"
          ? <ul key={p.id} id={`prev-${p.id}`}><li><Marked text={text} draft={draft} lang={textLang} /></li></ul>
          : <p key={p.id} id={`prev-${p.id}`}><Marked text={text} draft={draft} lang={textLang} /></p>;
      })}
      <h3>{t("tileSummary")}</h3>
      <p><Marked text={draft.study.summary.text} draft={draft} lang={target} /></p>
      <h3>{t("tileGlossary")}</h3>
      <dl>{draft.glossary.terms.map((g) => <div key={g.id}><dt lang={target}>{g.localized} <span lang="en" className="muted">({g.en})</span></dt><dd lang={target}>{g.definition}</dd></div>)}</dl>
    </div>
  );
}
