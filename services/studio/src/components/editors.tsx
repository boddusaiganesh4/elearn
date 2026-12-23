"use client";

import { Fragment, useEffect, useState } from "react";
import { t } from "@/i18n";
import { Dictate, Field } from "@/components/common";
import { kindLabel } from "@/components/ChapterParts";
import { FigureImage } from "@/components/FigureImage";
import { PageHead } from "@/components/PageViewer";
import { Icon } from "@/components/icons";
import { splitMarkers } from "@/lib/web/markers";
import { addChild, indent, move, outdent, outlineProblems, patchNode, removeNode } from "@/lib/web/outline";
import { flagSentence, lensOf, loadUndo, pushUndo, rejectTerm, saveUndo, setTermStatus, termsIn, termUsage, verifySentence, wordDiff, type UndoHistory } from "@/lib/web/review";
import type { Baseline, Draft, Paragraph } from "@/lib/types";
import { shortId } from "@/lib/web/labels";

export type EditorProps = { draft: Draft; update: (fn: (d: Draft) => void) => void; readOnly: boolean };

const lang = (d: Draft) => d.content.targetLanguage;

// ------------------------------------------------------------------ chapter text

/** Review canvas options for the chapter text (plan 5.2). */
export type ReviewView = {
  /** Sentence texts to compare against (the AI draft or the last published draft); undefined = no comparison. */
  baseline?: Baseline;
  compare: "off" | "ai" | "published";
  lens: boolean;
  changedOnly: boolean;
};

export function DiffText({ before, after, label }: { before: string; after: string; label: string }) {
  return (
    <p className="diff" aria-label={label}>
      {wordDiff(before, after).map((part, i) =>
        part.op === "same" ? <span key={i}>{part.text}</span>
          : part.op === "del" ? <del key={i}><span className="sr-only">{t("diffRemoved")} </span>{part.text}</del>
          : <ins key={i}><span className="sr-only">{t("diffAdded")} </span>{part.text}</ins>,
      )}
    </p>
  );
}

/** A term's card inside the text (plan 5.2): what it means, where it is used, and accept (lock), unlock or reject. */
export function TermPanel({ draft, update, readOnly, termId, onClose }: EditorProps & { termId: string; onClose: () => void }) {
  const [confirm, setConfirm] = useState(false);
  const term = draft.glossary.terms.find((x) => x.id === termId);
  if (!term) return null;
  const used = termUsage(draft, termId);
  return (
    <div className="term-panel" role="region" aria-label={t("termPanel", { term: term.en })}>
      <p><strong lang="en">{term.en}</strong> → <strong lang={lang(draft)}>{term.localized}</strong>{" "}
        <span className={`chip ${term.status === "locked" ? "ok" : "warn"}`}>{term.status === "locked" ? `🔒 ${t("termLocked")}` : t("termProposed")}</span></p>
      {term.definition && <p lang={lang(draft)}>{term.definition}</p>}
      <p className="fine"><strong>{t("usedIn")}:</strong> {used.length ? used.map((id) => <a className="cite" key={id} href={`#sent-${id}`}>{shortId(id)}</a>) : t("termNoUse")}</p>
      {!readOnly && (
        <div className="row">
          {term.status === "proposed"
            ? <button className="small primary" onClick={() => update((d) => setTermStatus(d, termId, "locked"))}>{t("termAccept")}</button>
            : <button className="small" onClick={() => update((d) => setTermStatus(d, termId, "proposed"))}>{t("termUnlock")}</button>}
          {term.status === "proposed" && (confirm
            ? <button className="small danger" onClick={() => { update((d) => rejectTerm(d, termId)); onClose(); }}>{t("termRejectConfirm", { n: used.length })}</button>
            : <button className="small" onClick={() => setConfirm(true)}>{t("termReject")}</button>)}
          <button className="small" onClick={onClose}>{t("close")}</button>
        </div>
      )}
    </div>
  );
}

/** Sentence text with its glossary terms underlined, for reading rather than editing. */
export function Marked({ text }: { text: string }) {
  return <>{splitMarkers(text).map((part, i) => (part.termId ? <span className="term" key={i}>{part.text}</span> : <span key={i}>{part.text}</span>))}</>;
}

export function StatusMark({ status }: { status: Paragraph["sentences"][number]["status"] }) {
  return <span className={`chip ${status === "verified" ? "ok" : status === "flagged" ? "bad" : "warn"}`}>{status === "verified" ? `✓ ${t("verified")}` : status === "flagged" ? `⚑ ${t("flaggedLabel")}` : t("needsReview")}</span>;
}

/** Per-sentence undo: the text before each focus, revert or dictation. Kept on this device across visits (plan 5.2). */
export function useSentenceUndo(draftId: string) {
  const [history, setHistory] = useState<UndoHistory>(() => loadUndo(draftId));
  useEffect(() => saveUndo(draftId, history), [draftId, history]);
  const remember = (key: string, text: string) => setHistory((h) => pushUndo(h, key, text));
  const forget = (key: string, text: string) => setHistory((h) => ({ ...h, [key]: (h[key] ?? []).filter((x) => x !== text) }));
  return { history, remember, forget };
}

/** `compact` is the reading layout, used when nothing can be edited: no boxes or buttons, status and terms beside the paragraph number. */
export function TextEditor({ draft, update, readOnly, level, target, review, compact = false }: EditorProps & { level: "standard" | "simple"; target?: string; review?: ReviewView; compact?: boolean }) {
  const { history, remember, forget } = useSentenceUndo(draft.draftId);
  const [openTerm, setOpenTerm] = useState<{ sentence: string; termId: string } | null>(null);
  const base = review?.compare !== "off" ? review?.baseline : undefined;
  const changed = (id: string, text: string) => !!base?.sentences[id] && base.sentences[id][level] !== text;
  const diffLabel = review?.compare === "published" ? t("diffSincePublished") : t("diffSinceAi");
  const revertLabel = review?.compare === "published" ? t("revertPublished") : t("revertAi");
  const paragraphs = draft.content.paragraphs.filter((p) => !review?.changedOnly || p.sentences.some((s) => changed(s.id, s[level])));

  const termChip = (id: string, sentence: string, inEnglish: boolean) => {
    const term = draft.glossary.terms.find((x) => x.id === id);
    const open = openTerm?.sentence === sentence && openTerm.termId === id;
    const locked = term?.status === "locked";
    return (
      <button key={id} className={`chip term-chip ${inEnglish ? "" : locked ? "ok" : "warn"}`} aria-expanded={open} onClick={() => setOpenTerm(open ? null : { sentence, termId: id })}>
        <span lang={inEnglish ? "en" : lang(draft)}>{(inEnglish ? term?.en : term?.localized) ?? id}</span>{" "}
        {inEnglish ? <Icon name="tag" size={14} /> : <span aria-hidden="true">{locked ? "🔒" : "?"}</span>}
        <span className="sr-only">{locked ? t("termLocked") : t("termProposed")}</span>
      </button>
    );
  };

  if (review?.changedOnly && paragraphs.length === 0) return <p className="muted" role="status">{t("noChanges")}</p>;
  return (
    <div>
      {paragraphs.map((p, n) => {
        const pi = draft.content.paragraphs.indexOf(p);
        const whole = p.sentences.some((s) => s.status === "flagged") ? "flagged" : p.sentences.every((s) => s.status === "verified") ? "verified" : "draft";
        const terms = [...new Set(p.sentences.flatMap((s) => termsIn(s[level])))];
        return (
          <Fragment key={p.id}>
          {p.page !== paragraphs[n - 1]?.page && <PageHead page={p.page} />}
          <section id={`para-${p.id}`} className="para" aria-label={`Paragraph ${shortId(p.id)}`}>
            <div className="para-head">
              <strong>{shortId(p.id)}</strong>
              {compact ? (
                <span className="kind-pill">{kindLabel(p.kind)}{p.kind === "heading" ? ` • H${p.headingLevel ?? 2}` : ""}</span>
              ) : (
                <>
                  <label>
                    <span className="sr-only">{t("paragraphKind")} {shortId(p.id)}</span>
                    <select disabled={readOnly} value={p.kind} onChange={(e) => update((d) => { d.content.paragraphs[pi].kind = e.target.value as Paragraph["kind"]; if (e.target.value !== "heading") delete d.content.paragraphs[pi].headingLevel; else d.content.paragraphs[pi].headingLevel ??= 2; })}>
                      {(["heading", "text", "list_item", "equation", "figure"] as const).map((k) => <option key={k} value={k}>{kindLabel(k)}</option>)}
                    </select>
                  </label>
                  {p.kind === "heading" && (
                    <label>
                      <span className="sr-only">{t("headingLevel")} {shortId(p.id)}</span>
                      <select disabled={readOnly} value={p.headingLevel ?? 2} onChange={(e) => update((d) => { d.content.paragraphs[pi].headingLevel = Number(e.target.value); })}>
                        {[1, 2, 3, 4].map((n) => <option key={n} value={n}>H{n}</option>)}
                      </select>
                    </label>
                  )}
                </>
              )}
              {compact && (
                <span className="para-tags">
                  {!review?.lens && <StatusMark status={whole} />}
                  {terms.map((id) => termChip(id, p.id, true))}
                </span>
              )}
            </div>
            {p.kind === "figure" && <FigureImage id={p.figureId} alt={draft.content.figures?.find((f) => f.id === p.figureId)?.alt ?? ""} lang={lang(draft)} />}
            {compact && openTerm?.sentence === p.id && <TermPanel draft={draft} update={update} readOnly={readOnly} termId={openTerm.termId} onClose={() => setOpenTerm(null)} />}
            {p.sentences.map((s, si) => {
              if (review?.changedOnly && !changed(s.id, s[level])) return null;
              const fid = `s-${s.id}`;
              const key = `${s.id}:${level}`;
              const setText = (text: string) => update((d) => { d.content.paragraphs[pi].sentences[si][level] = text; });
              const lens = lensOf(s);
              const was = base?.sentences[s.id]?.[level];
              const undoTo = [...(history[key] ?? [])].reverse().find((x) => x !== s[level]);
              const lensChip = <span className={`chip lens-chip lens-${lens.tone}`}><span aria-hidden="true">{lens.icon}</span> {t(lens.label, { pct: lens.pct ?? "" })}</span>;
              return (
                <div className={`pair${target === s.id ? " target" : ""}${review?.lens ? ` lens-${lens.tone}` : ""}`} key={s.id} id={`sent-${s.id}`} tabIndex={-1}>
                  <p className="src" lang="en">{s.source}</p>
                  {compact ? (
                    <>
                      <p className="tgt" lang={lang(draft)}><Marked text={s[level]} /></p>
                      {was !== undefined && was !== s[level] && <DiffText before={was} after={s[level]} label={diffLabel} />}
                      {review?.lens ? lensChip : p.sentences.length > 1 && whole !== "verified" && <StatusMark status={s.status} />}
                    </>
                  ) : (
                    <>
                      <label htmlFor={fid} className="sr-only">{level === "standard" ? t("levelStandard") : t("levelSimple")} · {shortId(s.id)}</label>
                      <textarea id={fid} lang={lang(draft)} readOnly={readOnly} value={s[level]}
                        onFocus={() => remember(key, s[level])}
                        onKeyDown={(e) => { if (e.key === "Escape") { e.preventDefault(); document.getElementById(`sent-${s.id}`)?.focus(); } }}
                        onChange={(e) => setText(e.target.value)} />
                      {was !== undefined && was !== s[level] && <DiffText before={was} after={s[level]} label={diffLabel} />}
                      {termsIn(s[level]).length > 0 && (
                        <p className="row term-row fine"><span className="muted">{t("termsHere")}</span>{termsIn(s[level]).map((id) => termChip(id, s.id, false))}</p>
                      )}
                      {openTerm?.sentence === s.id && <TermPanel draft={draft} update={update} readOnly={readOnly} termId={openTerm.termId} onClose={() => setOpenTerm(null)} />}
                      <div className="row">
                        {review?.lens ? lensChip : <StatusMark status={s.status} />}
                        {!readOnly && s.status !== "verified" && <button className="small" onClick={() => update((d) => verifySentence(d, s.id))}>{t("markVerified")} <kbd>V</kbd></button>}
                        {!readOnly && <button className="small" aria-pressed={s.status === "flagged"} onClick={() => update((d) => flagSentence(d, s.id))}>{s.status === "flagged" ? t("unflag") : t("flagColleague")} <kbd>F</kbd></button>}
                        {!readOnly && was !== undefined && was !== s[level] && <button className="small" onClick={() => { remember(key, s[level]); setText(was); }}>{revertLabel}</button>}
                        {!readOnly && undoTo !== undefined && <button className="small" onClick={() => { setText(undoTo); forget(key, undoTo); }}>{t("undoSentence")}</button>}
                        {!readOnly && <Dictate compact lang={lang(draft)} onText={(x) => { remember(key, s[level]); setText(`${s[level]} ${x}`.trim()); }} />}
                      </div>
                    </>
                  )}
                </div>
              );
            })}
          </section>
          </Fragment>
        );
      })}
    </div>
  );
}

// ------------------------------------------------------------------ the study material tabs

export { GlossaryEditor } from "@/components/tabs/Glossary";
export { MindmapEditor } from "@/components/MindmapEditor";
export { SummaryEditor } from "@/components/tabs/StudyGuide";
export { QuizEditor } from "@/components/tabs/Quiz";
export { FlashcardEditor } from "@/components/tabs/Flashcards";
export { QaEditor } from "@/components/tabs/Qa";
export { TablesEditor } from "@/components/tabs/Tables";
export { AudioScript } from "@/components/tabs/Audio";
