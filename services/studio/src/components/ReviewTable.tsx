"use client";

import { Fragment, useState } from "react";
import { Dictate, DictateNote } from "@/components/common";
import { kindLabel } from "@/components/ChapterParts";
import { FigureImage } from "@/components/FigureImage";
import { PageHead } from "@/components/PageViewer";
import { DiffText, type EditorProps, Marked, type ReviewView, StatusMark, TermPanel, useSentenceUndo } from "@/components/editors";
import { Icon } from "@/components/icons";
import { t, type Key } from "@/i18n";
import { languageName } from "@/lib/languages";
import type { FlagRow } from "@/lib/web/flags";
import { plainText } from "@/lib/web/markers";
import { flagSentence, lensOf, termsIn, verifySentence } from "@/lib/web/review";
import type { Baselines, Paragraph, Sentence } from "@/lib/types";
import { shortId } from "@/lib/web/labels";

const SHOW = ["all", "review", "flagged", "verified", "notes"] as const;
type Show = (typeof SHOW)[number];

type Props = EditorProps & {
  level: "standard" | "simple";
  onLevel: (level: "standard" | "simple") => void;
  compare: ReviewView["compare"];
  onCompare: (compare: ReviewView["compare"]) => void;
  changedOnly: boolean;
  onChangedOnly: (on: boolean) => void;
  lensOn: boolean;
  onLens: (on: boolean) => void;
  baselines: Baselines | null;
  target?: string;
  language: string;
  /** The checks' notes on this draft, one row each. */
  notes: FlagRow[];
  onResolve: (id: string, resolved: boolean) => void;
  /** The text can be changed now. */
  canEdit: boolean;
  /** This person may start a new version of an approved chapter. */
  canStartEdit: boolean;
  onStartEdit: (sentenceId: string) => void;
};

/** The chapter text as a table, one line per sentence: used while the editor has the room of the folded sources panel. */
export function ReviewTable(props: Props) {
  const { draft, update, readOnly, level, compare, changedOnly, lensOn, baselines, target, language, notes, canEdit, canStartEdit } = props;
  const { history, remember, forget } = useSentenceUndo(draft.draftId);
  const [query, setQuery] = useState("");
  const [show, setShow] = useState<Show>("all");
  const [open, setOpen] = useState<{ sentence: string; panel: "notes" | "history" } | null>(null);
  const [openTerm, setOpenTerm] = useState<{ sentence: string; termId: string } | null>(null);
  const lang = draft.content.targetLanguage;
  const base = compare === "off" ? undefined : baselines?.[compare];

  // A note on a whole paragraph is shown with its first sentence.
  const notesOf = (p: Paragraph, s: Sentence, i: number) => notes.filter((n) => n.sentenceId === s.id || (!n.sentenceId && i === 0 && n.paragraphId === p.id));
  const needle = query.trim().toLowerCase();
  const matches = (p: Paragraph, s: Sentence, i: number) =>
    (show === "all" || (show === "review" ? s.status === "draft" : show === "notes" ? notesOf(p, s, i).length > 0 : s.status === show)) &&
    (!needle || `${s.source} ${plainText(s[level])}`.toLowerCase().includes(needle)) &&
    (!changedOnly || (!!base?.sentences[s.id] && base.sentences[s.id][level] !== s[level]));

  const rows = draft.content.paragraphs
    .map((p, pi) => ({ p, pi, lines: p.sentences.map((s, si) => ({ s, si })).filter(({ s, si }) => matches(p, s, si)) }))
    .filter((r) => r.lines.length > 0);

  return (
    <div className="rt">
      <div className="rt-top">
        <div className="rt-tools">
          <label className="rt-search">
            <Icon name="search" size={16} />
            <span className="sr-only">{t("searchEditor")}</span>
            <input type="search" placeholder={t("searchEditor")} value={query} onChange={(e) => setQuery(e.target.value)} />
          </label>
          <label>
            <span className="sr-only">{t("filterItems")}</span>
            <select value={show} onChange={(e) => setShow(e.target.value as Show)}>
              {SHOW.map((x) => <option key={x} value={x}>{t(`show_${x}` as Key)}</option>)}
            </select>
          </label>
          <label>
            <span className="sr-only">{t("compareWith")}</span>
            <select value={compare} onChange={(e) => props.onCompare(e.target.value as ReviewView["compare"])}>
              <option value="ai">{t("showSinceAi")}</option>
              {baselines?.published && <option value="published">{t("showSincePublished")}</option>}
              <option value="off">{t("showOff")}</option>
            </select>
          </label>
          <label className="rt-check"><input type="checkbox" checked={changedOnly} disabled={compare === "off"} onChange={(e) => props.onChangedOnly(e.target.checked)} /> {t("changedOnly")}</label>
          <button aria-pressed={lensOn} onClick={() => props.onLens(!lensOn)}><Icon name="search" size={16} /> {t("confidenceLens")}</button>
          <span className="rt-keys" title={t("reviewKeys")}><Icon name="keyboard" size={18} /> {t("keysShort")}</span>
        </div>
        <div className="rt-cols">
          <span aria-hidden="true">{t("colItem")}</span>
          <span aria-hidden="true">{t("colSource")}</span>
          <div className="rt-col-tgt">
            <span aria-hidden="true">{t(level === "standard" ? "colTranslation" : "colSimple", { lang: languageName(language) })}</span>
            <div className="rt-level" role="group" aria-label={t("previewLevel")}>
              {(["standard", "simple"] as const).map((l) => (
                <button key={l} aria-pressed={level === l} onClick={() => props.onLevel(l)}>{t(l === "standard" ? "levelStandard" : "levelSimple")}</button>
              ))}
            </div>
          </div>
          <span aria-hidden="true">{t("colActions2")}</span>
        </div>
      </div>

      {canEdit && <DictateNote />}
      {rows.length === 0 && <p className="muted" role="status">{changedOnly && !needle && show === "all" ? t("noChanges") : t("noItemsMatch")}</p>}

      {rows.map(({ p, pi, lines }, at) => (
        <Fragment key={p.id}>
        {p.page !== rows[at - 1]?.p.page && <PageHead page={p.page} />}
        <section id={`para-${p.id}`} className={`rt-row${p.kind === "heading" ? " heading" : ""}`} aria-label={`Paragraph ${shortId(p.id)}`}>
          {p.kind === "figure" && <div className="rt-figure"><div><FigureImage id={p.figureId} alt={draft.content.figures?.find((f) => f.id === p.figureId)?.alt ?? ""} lang={lang} /></div></div>}
          {lines.map(({ s, si }, n) => {
            const lens = lensOf(s);
            const was = base?.sentences[s.id]?.[level];
            const key = `${s.id}:${level}`;
            const setText = (text: string) => update((d) => { d.content.paragraphs[pi].sentences[si][level] = text; });
            const mine = notesOf(p, s, si);
            const waiting = mine.filter((x) => !x.resolved).length;
            const shown = open?.sentence === s.id ? open.panel : null;
            const toggle = (panel: "notes" | "history") => setOpen(shown === panel ? null : { sentence: s.id, panel });
            const flagged = s.status === "flagged";
            const ai = baselines?.ai?.sentences[s.id]?.[level];
            const published = baselines?.published?.sentences[s.id]?.[level];
            const versions = [{ label: t("historyAi"), text: ai }, { label: t("historyPublished"), text: published }].filter((v): v is { label: string; text: string } => v.text !== undefined && v.text !== s[level]);
            const undoTo = [...(history[key] ?? [])].reverse().find((x) => x !== s[level]);
            return (
              <div key={s.id} id={`sent-${s.id}`} tabIndex={-1} className={`rt-line pair${target === s.id ? " target" : ""}${lensOn ? ` lens-${lens.tone}` : ""}`}>
                <div className="rt-item">
                  {n === 0 && (
                    <div className="rt-ids">
                      <span className="rt-pill">{shortId(p.id)}</span>
                      {canEdit ? (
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
                                {[1, 2, 3, 4].map((h) => <option key={h} value={h}>H{h}</option>)}
                              </select>
                            </label>
                          )}
                        </>
                      ) : (
                        <span className="rt-pill">{kindLabel(p.kind)}{p.kind === "heading" ? ` • H${p.headingLevel ?? 2}` : ""}</span>
                      )}
                    </div>
                  )}
                  {lensOn
                    ? <span className={`chip lens-chip lens-${lens.tone}`}><span aria-hidden="true">{lens.icon}</span> {t(lens.label, { pct: lens.pct ?? "" })}</span>
                    : <StatusMark status={s.status} />}
                </div>
                <p className="rt-en" lang="en">{s.source}</p>
                <div className="rt-tgt">
                  {canEdit ? (
                    <>
                      <label htmlFor={`s-${s.id}`} className="sr-only">{t(level === "standard" ? "levelStandard" : "levelSimple")} · {shortId(s.id)}</label>
                      <textarea id={`s-${s.id}`} lang={lang} readOnly={readOnly} value={s[level]}
                        onFocus={() => remember(key, s[level])}
                        onKeyDown={(e) => { if (e.key === "Escape") { e.preventDefault(); document.getElementById(`sent-${s.id}`)?.focus(); } }}
                        onChange={(e) => setText(e.target.value)} />
                      {!readOnly && <Dictate compact lang={lang} onText={(x) => { remember(key, s[level]); setText(`${s[level]} ${x}`.trim()); }} />}
                    </>
                  ) : (
                    <p lang={lang}><Marked text={s[level]} /></p>
                  )}
                  {was !== undefined && was !== s[level] && <DiffText before={was} after={s[level]} label={t(compare === "published" ? "diffSincePublished" : "diffSinceAi")} />}
                </div>
                <div className="rt-meta">
                  <div className="rt-terms">
                    {termsIn(s[level]).map((id) => {
                      const term = draft.glossary.terms.find((x) => x.id === id);
                      const on = openTerm?.sentence === s.id && openTerm.termId === id;
                      return (
                        <button key={id} className="rt-term" aria-expanded={on} onClick={() => setOpenTerm(on ? null : { sentence: s.id, termId: id })}>
                          <span lang="en">{term?.en ?? id}</span><span className="sr-only">: {term?.status === "locked" ? t("termLocked") : t("termProposed")}</span>
                        </button>
                      );
                    })}
                  </div>
                  <div className="rt-actions">
                    {canEdit && !readOnly && s.status !== "verified" && (
                      <button title={t("actMarkVerified", { id: shortId(s.id) })} aria-label={t("actMarkVerified", { id: shortId(s.id) })} onClick={() => update((d) => verifySentence(d, s.id))}><Icon name="check" size={19} /></button>
                    )}
                    <button title={canEdit || canStartEdit ? t("actEdit", { id: shortId(s.id) }) : t("reviewerReadOnly")} aria-label={t("actEdit", { id: shortId(s.id) })} disabled={canEdit ? readOnly : !canStartEdit}
                      onClick={() => (canEdit ? document.getElementById(`s-${s.id}`)?.focus() : props.onStartEdit(s.id))}><Icon name="pen" size={18} /></button>
                    <button title={waiting ? t("actNotesN", { id: shortId(s.id), n: waiting }) : t("actNotes", { id: shortId(s.id) })} aria-label={waiting ? t("actNotesN", { id: shortId(s.id), n: waiting }) : t("actNotes", { id: shortId(s.id) })} aria-expanded={shown === "notes"} onClick={() => toggle("notes")}>
                      <Icon name="chat" size={18} />{waiting > 0 && <span className="rt-badge" aria-hidden="true">{waiting}</span>}
                    </button>
                    <button title={t("actHistory", { id: shortId(s.id) })} aria-label={t("actHistory", { id: shortId(s.id) })} aria-expanded={shown === "history"} onClick={() => toggle("history")}><Icon name="history" size={18} /></button>
                    <button className={flagged ? "flagged" : undefined} title={!canEdit ? t("needsNewVersion") : t(flagged ? "actUnflag" : "actFlag", { id: shortId(s.id) })} aria-label={t(flagged ? "actUnflag" : "actFlag", { id: shortId(s.id) })} aria-pressed={flagged} disabled={!canEdit || readOnly}
                      onClick={() => update((d) => flagSentence(d, s.id))}><Icon name="flag" size={18} /></button>
                  </div>
                </div>

                {openTerm?.sentence === s.id && <div className="rt-more"><TermPanel draft={draft} update={update} readOnly={readOnly} termId={openTerm.termId} onClose={() => setOpenTerm(null)} /></div>}
                {shown === "notes" && (
                  <div className="rt-more" role="region" aria-label={t("actNotes", { id: shortId(s.id) })}>
                    {mine.length === 0 ? <p className="muted">{t("noNotes")}</p> : (
                      <ul>
                        {mine.map((x) => (
                          <li key={x.id}>
                            <span className={`chip ${x.blocking && !x.resolved ? "bad" : ""}`}>{x.kind.replaceAll("_", " ")}</span>
                            {x.resolved && <span className="chip ok">✓ {t("filterResolved")}</span>}
                            <span>{shortId(x.message)}</span>
                            <button className="small" disabled={readOnly} onClick={() => props.onResolve(x.id, !x.resolved)}>{x.resolved ? t("reopen") : t("resolve")}</button>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                )}
                {shown === "history" && (
                  <div className="rt-more" role="region" aria-label={t("actHistory", { id: shortId(s.id) })}>
                    {versions.length === 0 ? <p className="muted">{t("historySame")}</p> : (
                      <ul>
                        <li><strong>{t("historyNow")}</strong><span lang={lang}>{plainText(s[level])}</span></li>
                        {versions.map((v) => (
                          <li key={v.label}>
                            <strong>{v.label}</strong><span lang={lang}>{plainText(v.text)}</span>
                            {!readOnly && <button className="small" onClick={() => { remember(key, s[level]); setText(v.text); }}>{t("historyUse")}</button>}
                          </li>
                        ))}
                      </ul>
                    )}
                    {!readOnly && undoTo !== undefined && <button className="small" onClick={() => { setText(undoTo); forget(key, undoTo); }}>{t("undoSentence")}</button>}
                  </div>
                )}
              </div>
            );
          })}
        </section>
        </Fragment>
      ))}
    </div>
  );
}
