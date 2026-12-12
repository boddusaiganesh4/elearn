"use client";

import { useEffect, useState } from "react";
import { t } from "@/i18n";
import { Dictate, Field } from "@/components/common";
import { ParagraphPicker } from "@/components/ParagraphPicker";
import { addChild, indent, move, outdent, outlineProblems, patchNode, removeNode } from "@/lib/web/outline";
import { flagSentence, lensOf, loadUndo, pushUndo, rejectTerm, saveUndo, setTermStatus, termsIn, termUsage, verifySentence, wordDiff, type UndoHistory } from "@/lib/web/review";
import type { Baseline, Draft, Paragraph } from "@/lib/types";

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

function DiffText({ before, after, label }: { before: string; after: string; label: string }) {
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
function TermPanel({ draft, update, readOnly, termId, onClose }: EditorProps & { termId: string; onClose: () => void }) {
  const [confirm, setConfirm] = useState(false);
  const term = draft.glossary.terms.find((x) => x.id === termId);
  if (!term) return null;
  const used = termUsage(draft, termId);
  return (
    <div className="term-panel" role="region" aria-label={t("termPanel", { term: term.en })}>
      <p><strong lang="en">{term.en}</strong> → <strong lang={lang(draft)}>{term.localized}</strong>{" "}
        <span className={`chip ${term.status === "locked" ? "ok" : "warn"}`}>{term.status === "locked" ? `🔒 ${t("termLocked")}` : t("termProposed")}</span></p>
      {term.definition && <p lang={lang(draft)}>{term.definition}</p>}
      <p className="fine"><strong>{t("usedIn")}:</strong> {used.length ? used.map((id) => <a className="cite" key={id} href={`#sent-${id}`}>{id}</a>) : t("termNoUse")}</p>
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

export function TextEditor({ draft, update, readOnly, level, target, review }: EditorProps & { level: "standard" | "simple"; target?: string; review?: ReviewView }) {
  // Per-sentence undo: the text before each focus, revert or dictation. Kept on this device across visits (plan 5.2).
  const [history, setHistory] = useState<UndoHistory>(() => loadUndo(draft.draftId));
  useEffect(() => saveUndo(draft.draftId, history), [draft.draftId, history]);
  const remember = (key: string, text: string) => setHistory((h) => pushUndo(h, key, text));
  const [openTerm, setOpenTerm] = useState<{ sentence: string; termId: string } | null>(null);
  const base = review?.compare !== "off" ? review?.baseline : undefined;
  const changed = (id: string, text: string) => !!base?.sentences[id] && base.sentences[id][level] !== text;
  const diffLabel = review?.compare === "published" ? t("diffSincePublished") : t("diffSinceAi");
  const revertLabel = review?.compare === "published" ? t("revertPublished") : t("revertAi");
  const paragraphs = draft.content.paragraphs.filter((p) => !review?.changedOnly || p.sentences.some((s) => changed(s.id, s[level])));

  if (review?.changedOnly && paragraphs.length === 0) return <p className="muted" role="status">{t("noChanges")}</p>;
  return (
    <div>
      {paragraphs.map((p) => {
        const pi = draft.content.paragraphs.indexOf(p);
        return (
          <section key={p.id} id={`para-${p.id}`} aria-label={`Paragraph ${p.id}`}>
            <div className="row" style={{ marginTop: 12 }}>
              <strong>{p.id}</strong>
              <label style={{ fontWeight: 400 }}>
                <span className="sr-only">{t("paragraphKind")} {p.id}</span>
                <select disabled={readOnly} value={p.kind} onChange={(e) => update((d) => { d.content.paragraphs[pi].kind = e.target.value as Paragraph["kind"]; if (e.target.value !== "heading") delete d.content.paragraphs[pi].headingLevel; else d.content.paragraphs[pi].headingLevel ??= 2; })} style={{ width: "auto" }}>
                  {["heading", "text", "list_item", "equation", "figure"].map((k) => <option key={k}>{k}</option>)}
                </select>
              </label>
              {p.kind === "heading" && (
                <label style={{ fontWeight: 400 }}>
                  <span className="sr-only">{t("headingLevel")} {p.id}</span>
                  <select disabled={readOnly} value={p.headingLevel ?? 2} onChange={(e) => update((d) => { d.content.paragraphs[pi].headingLevel = Number(e.target.value); })} style={{ width: "auto" }}>
                    {[1, 2, 3, 4].map((n) => <option key={n} value={n}>H{n}</option>)}
                  </select>
                </label>
              )}
            </div>
            {p.sentences.map((s, si) => {
              if (review?.changedOnly && !changed(s.id, s[level])) return null;
              const fid = `s-${s.id}`;
              const key = `${s.id}:${level}`;
              const setText = (text: string) => update((d) => { d.content.paragraphs[pi].sentences[si][level] = text; });
              const lens = lensOf(s);
              const was = base?.sentences[s.id]?.[level];
              const undoTo = [...(history[key] ?? [])].reverse().find((x) => x !== s[level]);
              return (
                <div className={`pair${target === s.id ? " target" : ""}${review?.lens ? ` lens-${lens.tone}` : ""}`} key={s.id} id={`sent-${s.id}`} tabIndex={-1}>
                  <div className="src"><span className="hint">{s.id}</span><p lang="en" style={{ margin: 0 }}>{s.source}</p></div>
                  <div>
                    <label htmlFor={fid}>{level === "standard" ? t("levelStandard") : t("levelSimple")} · {s.id}</label>
                    <textarea id={fid} lang={lang(draft)} readOnly={readOnly} value={s[level]}
                      onFocus={() => remember(key, s[level])}
                      onKeyDown={(e) => { if (e.key === "Escape") { e.preventDefault(); document.getElementById(`sent-${s.id}`)?.focus(); } }}
                      onChange={(e) => setText(e.target.value)} />
                    {was !== undefined && was !== s[level] && <DiffText before={was} after={s[level]} label={diffLabel} />}
                    {termsIn(s[level]).length > 0 && (
                      <p className="row term-row fine"><span className="muted">{t("termsHere")}</span>
                        {termsIn(s[level]).map((id) => {
                          const term = draft.glossary.terms.find((x) => x.id === id);
                          const open = openTerm?.sentence === s.id && openTerm.termId === id;
                          return (
                            <button key={id} className={`chip term-chip ${term?.status === "locked" ? "ok" : "warn"}`} aria-expanded={open}
                              onClick={() => setOpenTerm(open ? null : { sentence: s.id, termId: id })}>
                              <span lang={lang(draft)}>{term?.localized ?? id}</span> <span aria-hidden="true">{term?.status === "locked" ? "🔒" : "?"}</span>
                              <span className="sr-only">{term?.status === "locked" ? t("termLocked") : t("termProposed")}</span>
                            </button>
                          );
                        })}
                      </p>
                    )}
                    {openTerm?.sentence === s.id && <TermPanel draft={draft} update={update} readOnly={readOnly} termId={openTerm.termId} onClose={() => setOpenTerm(null)} />}
                    <div className="row">
                      {review?.lens ? (
                        <span className={`chip lens-chip lens-${lens.tone}`}><span aria-hidden="true">{lens.icon}</span> {t(lens.label, { pct: lens.pct ?? "" })}</span>
                      ) : (
                        <span className={`chip ${s.status === "verified" ? "ok" : s.status === "flagged" ? "bad" : "warn"}`}>{s.status === "verified" ? `✓ ${t("verified")}` : s.status === "flagged" ? `⚑ ${t("flaggedLabel")}` : t("needsReview")}</span>
                      )}
                      {!readOnly && s.status !== "verified" && <button className="small" onClick={() => update((d) => verifySentence(d, s.id))}>{t("markVerified")} <kbd>V</kbd></button>}
                      {!readOnly && <button className="small" aria-pressed={s.status === "flagged"} onClick={() => update((d) => flagSentence(d, s.id))}>{s.status === "flagged" ? t("unflag") : t("flagColleague")} <kbd>F</kbd></button>}
                      {!readOnly && was !== undefined && was !== s[level] && <button className="small" onClick={() => { remember(key, s[level]); setText(was); }}>{revertLabel}</button>}
                      {!readOnly && undoTo !== undefined && <button className="small" onClick={() => { setText(undoTo); setHistory((h) => ({ ...h, [key]: (h[key] ?? []).filter((x) => x !== undoTo) })); }}>{t("undoSentence")}</button>}
                      {!readOnly && <Dictate compact lang={lang(draft)} onText={(x) => { remember(key, s[level]); setText(`${s[level]} ${x}`.trim()); }} />}
                    </div>
                  </div>
                </div>
              );
            })}
          </section>
        );
      })}
    </div>
  );
}

// ------------------------------------------------------------------ glossary

export function GlossaryEditor({ draft, update, readOnly }: EditorProps) {
  return (
    <div>
      <p className="muted">{t("glossaryHelp")}</p>
      {draft.glossary.terms.map((term, i) => (
        <article className="card" key={term.id}>
          <h3>{term.en} <span className={`chip ${term.status === "locked" ? "ok" : "warn"}`}>{term.status === "locked" ? `🔒 ${t("termLocked")}` : t("termProposed")}</span></h3>
          <Field id={`g-l-${i}`} label={t("termLocalized")}><input id={`g-l-${i}`} lang={lang(draft)} readOnly={readOnly} value={term.localized} onChange={(e) => update((d) => { d.glossary.terms[i].localized = e.target.value; })} /></Field>
          <Field id={`g-d-${i}`} label={t("termDefinition")}><textarea id={`g-d-${i}`} lang={lang(draft)} readOnly={readOnly} value={term.definition} onChange={(e) => update((d) => { d.glossary.terms[i].definition = e.target.value; })} /></Field>
          <Field id={`g-e-${i}`} label={t("termExample")}><textarea id={`g-e-${i}`} lang={lang(draft)} readOnly={readOnly} value={term.example} onChange={(e) => update((d) => { d.glossary.terms[i].example = e.target.value; })} /></Field>
          <p><strong>{t("usedIn")}:</strong> {term.paragraphIds.map((p) => <a className="cite" key={p} href={`#para-${p}`}>{p}</a>)}</p>
          <button disabled={readOnly} aria-pressed={term.status === "locked"} onClick={() => update((d) => { d.glossary.terms[i].status = term.status === "locked" ? "proposed" : "locked"; })}>{term.status === "locked" ? t("termUnlock") : t("termLock")}</button>
        </article>
      ))}
    </div>
  );
}

// ------------------------------------------------------------------ mind map

export { MindmapEditor } from "@/components/MindmapEditor";

// ------------------------------------------------------------------ summary, quiz, flashcards, qa, tables

export function SummaryEditor({ draft, update, readOnly }: EditorProps) {
  return (
    <div>
      <p className="muted">{t("summaryHelp")}</p>
      <Field id="sum" label={t("summaryText")}><textarea id="sum" lang={lang(draft)} style={{ minHeight: 160 }} readOnly={readOnly} value={draft.study.summary.text} onChange={(e) => update((d) => { d.study.summary.text = e.target.value; })} /></Field>
      <ParagraphPicker id="sum-p" value={draft.study.summary.paragraphIds} paragraphs={draft.content.paragraphs} disabled={readOnly} onChange={(v) => update((d) => { d.study.summary.paragraphIds = v; })} />
    </div>
  );
}

export function QuizEditor({ draft, update, readOnly }: EditorProps) {
  return (
    <div>
      {draft.study.quiz.map((q, i) => (
        <article className="card" key={q.id}>
          <h3>{q.id}</h3>
          <Field id={`q-s-${i}`} label={t("quizStem")}><textarea id={`q-s-${i}`} lang={lang(draft)} readOnly={readOnly} value={q.stem} onChange={(e) => update((d) => { d.study.quiz[i].stem = e.target.value; })} /></Field>
          {q.options.map((o, j) => (
            <div key={o.id} className="card" style={{ background: "var(--subtle)" }}>
              <Field id={`q-o-${i}-${j}`} label={t("quizOption", { id: o.id })}><input id={`q-o-${i}-${j}`} lang={lang(draft)} readOnly={readOnly} value={o.text} onChange={(e) => update((d) => { d.study.quiz[i].options[j].text = e.target.value; })} /></Field>
              <Field id={`q-f-${i}-${j}`} label={`${t("quizIfChosen")} (${o.id})`}><textarea id={`q-f-${i}-${j}`} lang={lang(draft)} readOnly={readOnly} value={o.ifChosen ?? ""} onChange={(e) => update((d) => { d.study.quiz[i].options[j].ifChosen = e.target.value; })} /></Field>
            </div>
          ))}
          <Field id={`q-c-${i}`} label={t("quizCorrect")}>
            <select id={`q-c-${i}`} disabled={readOnly} value={q.correctOptionId} onChange={(e) => update((d) => { d.study.quiz[i].correctOptionId = e.target.value; })}>
              {q.options.map((o) => <option key={o.id} value={o.id}>{o.id}</option>)}
            </select>
          </Field>
          <Field id={`q-h-${i}`} label={t("quizHint")}><input id={`q-h-${i}`} lang={lang(draft)} readOnly={readOnly} value={q.hint} onChange={(e) => update((d) => { d.study.quiz[i].hint = e.target.value; })} /></Field>
          <Field id={`q-x-${i}`} label={t("quizExplanation")}><textarea id={`q-x-${i}`} lang={lang(draft)} readOnly={readOnly} value={q.explanation} onChange={(e) => update((d) => { d.study.quiz[i].explanation = e.target.value; })} /></Field>
          <ParagraphPicker id={`q-p-${i}`} value={q.paragraphIds} paragraphs={draft.content.paragraphs} disabled={readOnly} onChange={(v) => update((d) => { d.study.quiz[i].paragraphIds = v; })} />
        </article>
      ))}
    </div>
  );
}

export function FlashcardEditor({ draft, update, readOnly }: EditorProps) {
  return (
    <div>
      {draft.study.flashcards.map((c, i) => (
        <article className="card" key={c.id}>
          <h3>{c.id}</h3>
          <Field id={`f-f-${i}`} label={t("cardFront")}><input id={`f-f-${i}`} lang={lang(draft)} readOnly={readOnly} value={c.front} onChange={(e) => update((d) => { d.study.flashcards[i].front = e.target.value; })} /></Field>
          <Field id={`f-b-${i}`} label={t("cardBack")}><textarea id={`f-b-${i}`} lang={lang(draft)} readOnly={readOnly} value={c.back} onChange={(e) => update((d) => { d.study.flashcards[i].back = e.target.value; })} /></Field>
          <ParagraphPicker id={`f-p-${i}`} value={c.paragraphIds} paragraphs={draft.content.paragraphs} disabled={readOnly} onChange={(v) => update((d) => { d.study.flashcards[i].paragraphIds = v; })} />
        </article>
      ))}
    </div>
  );
}

export function QaEditor({ draft, update, readOnly }: EditorProps) {
  const [raw, setRaw] = useState<Record<string, string>>({});
  return (
    <div>
      {draft.qa.items.map((item, i) => (
        <article className="card" key={item.id}>
          <h3>{item.id}</h3>
          <Field id={`a-q-${i}`} label={t("qaQuestions")}>
            <textarea id={`a-q-${i}`} lang={lang(draft)} readOnly={readOnly} value={raw[item.id] ?? item.questions.join("\n")} onChange={(e) => { setRaw({ ...raw, [item.id]: e.target.value }); update((d) => { d.qa.items[i].questions = e.target.value.split("\n").map((x) => x.trim()).filter(Boolean); }); }} />
          </Field>
          <Field id={`a-a-${i}`} label={t("qaAnswer")}><textarea id={`a-a-${i}`} lang={lang(draft)} readOnly={readOnly} value={item.answer} onChange={(e) => update((d) => { d.qa.items[i].answer = e.target.value; })} /></Field>
          <ParagraphPicker id={`a-p-${i}`} value={item.paragraphIds} paragraphs={draft.content.paragraphs} disabled={readOnly} onChange={(v) => update((d) => { d.qa.items[i].paragraphIds = v; })} />
        </article>
      ))}
    </div>
  );
}

export function TablesEditor({ draft, update, readOnly }: EditorProps) {
  const tables = draft.study.comparisonTables ?? [];
  const mut = (fn: (list: NonNullable<Draft["study"]["comparisonTables"]>) => void) => update((d) => { d.study.comparisonTables ??= []; fn(d.study.comparisonTables); });
  return (
    <div>
      <p className="muted">{t("tablesHelp")}</p>
      {tables.length === 0 && <p>{t("noTables")}</p>}
      {tables.map((tb, ti) => (
        <article className="card" key={tb.id}>
          <Field id={`t-t-${ti}`} label={t("tableTitle")}><input id={`t-t-${ti}`} lang={lang(draft)} readOnly={readOnly} value={tb.title} onChange={(e) => mut((l) => { l[ti].title = e.target.value; })} /></Field>
          <div style={{ overflowX: "auto" }}>
            <table>
              <thead>
                <tr>{tb.columns.map((c, ci) => (
                  <th key={ci}><label className="sr-only" htmlFor={`t-c-${ti}-${ci}`}>Column {ci + 1}</label><input id={`t-c-${ti}-${ci}`} lang={lang(draft)} readOnly={readOnly} value={c} onChange={(e) => mut((l) => { l[ti].columns[ci] = e.target.value; })} /></th>
                ))}</tr>
              </thead>
              <tbody>
                {tb.rows.map((r, ri) => (
                  <tr key={ri}>{r.map((cell, ci) => (
                    <td key={ci}><label className="sr-only" htmlFor={`t-r-${ti}-${ri}-${ci}`}>Row {ri + 1}, column {ci + 1}</label><input id={`t-r-${ti}-${ri}-${ci}`} lang={lang(draft)} readOnly={readOnly} value={cell} onChange={(e) => mut((l) => { l[ti].rows[ri][ci] = e.target.value; })} /></td>
                  ))}</tr>
                ))}
              </tbody>
            </table>
          </div>
          {!readOnly && (
            <div className="row" style={{ marginTop: 8 }}>
              <button className="small" disabled={tb.rows.length >= 8} onClick={() => mut((l) => { l[ti].rows.push(l[ti].columns.map(() => "")); })}>{t("addRow")}</button>
              <button className="small" disabled={tb.rows.length <= 1} onClick={() => mut((l) => { l[ti].rows.pop(); })}>{t("removeRow")}</button>
              <button className="small" disabled={tb.columns.length >= 4} onClick={() => mut((l) => { l[ti].columns.push(""); l[ti].rows.forEach((r) => r.push("")); })}>{t("addColumn")}</button>
              <button className="small" disabled={tb.columns.length <= 2} onClick={() => mut((l) => { l[ti].columns.pop(); l[ti].rows.forEach((r) => r.pop()); })}>{t("removeColumn")}</button>
              <button className="small danger" onClick={() => mut((l) => { l.splice(ti, 1); })}>{t("deleteNode")}<span className="sr-only"> {tb.title}</span></button>
            </div>
          )}
          <ParagraphPicker id={`t-p-${ti}`} value={tb.paragraphIds} paragraphs={draft.content.paragraphs} disabled={readOnly} onChange={(v) => mut((l) => { l[ti].paragraphIds = v; })} />
        </article>
      ))}
      {!readOnly && tables.length < 3 && (
        <button onClick={() => mut((l) => { l.push({ id: `table-${Date.now().toString(36)}`, title: "New table", columns: ["Item", "Detail"], rows: [["", ""]], paragraphIds: draft.content.paragraphs.slice(0, 1).map((p) => p.id) }); })}>{t("addTable")}</button>
      )}
    </div>
  );
}
