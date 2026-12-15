"use client";

import { t } from "@/i18n";
import type { EditorProps } from "@/components/editors";
import { ParagraphPicker } from "@/components/ParagraphPicker";
import { Rich, Toolbar } from "@/components/tabs/kit";
import { plainText } from "@/lib/web/markers";

export function SummaryEditor({ draft, update, readOnly }: EditorProps) {
  const lang = draft.content.targetLanguage;
  const { text, paragraphIds } = draft.study.summary;
  const words = plainText(text).split(/\s+/).filter(Boolean).length;
  const examples = draft.study.workedExamples ?? [];

  return (
    <div className="tb">
      <Toolbar summary={t("summaryCounts", { words, sources: paragraphIds.length })} />
      <section className="doc" aria-labelledby="doc-h">
        <h3 id="doc-h">{t("summaryText")}</h3>
        {!readOnly && <p className="tb-help">{t("summaryHelp")}</p>}
        {readOnly
          ? <p className="doc-body"><Rich text={text} draft={draft} lang={lang} /></p>
          : <textarea className="doc-body" lang={lang} aria-labelledby="doc-h" value={text} onChange={(e) => update((d) => { d.study.summary.text = e.target.value; })} />}
        {!readOnly && plainText(text) !== text && <p className="fx-hint">{t("markerHint")}</p>}
        <ParagraphPicker id="sum-p" value={paragraphIds} paragraphs={draft.content.paragraphs} language={lang} disabled={readOnly} onChange={(v) => update((d) => { d.study.summary.paragraphIds = v; })} />
      </section>
      {examples.map((ex) => (
        <section className="doc" key={ex.id} aria-labelledby={`we-${ex.id}`}>
          <p className="doc-kicker">{t("workedExample")}</p>
          <h3 id={`we-${ex.id}`} lang={lang}>{plainText(ex.title)}</h3>
          <ol>{ex.steps.map((step, n) => <li key={n}><Rich text={step} draft={draft} lang={lang} /></li>)}</ol>
          <ParagraphPicker id={`we-p-${ex.id}`} value={ex.paragraphIds} paragraphs={draft.content.paragraphs} language={lang} />
        </section>
      ))}
    </div>
  );
}
