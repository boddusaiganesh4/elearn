"use client";

import { useState } from "react";
import { t, type Key } from "@/i18n";
import { ErrorAlert } from "@/components/common";
import type { EditorProps } from "@/components/editors";
import { Icon } from "@/components/icons";
import { Preview } from "@/components/Preview";
import { Toolbar } from "@/components/tabs/kit";
import { languageName } from "@/lib/languages";
import { CHAPTER_LANGUAGES, editTranslation, inLanguage, ownName, translationState, type TranslationState } from "@/lib/translations";
import { useLinePlayer } from "@/lib/web/speech";
import type { Draft, LessonLine } from "@/lib/types";

const named = (code: string) => `${ownName(code)} · ${code === "en" ? "English" : languageName(code)}`;

function stateOf(s: TranslationState): { text: string; cls: string } {
  if (s.checked) return { text: t("lgApproved"), cls: "ok" };
  if (s.missing.size + s.stale.size) return { text: t("lgToMake", { n: s.missing.size + s.stale.size }), cls: "warn" };
  if (s.flagged.size) return { text: t("lgToCheck", { n: s.flagged.size }), cls: "warn" };
  return { text: s.source.size ? t("lgNotApproved") : t("lgEmpty"), cls: "" };
}

/** The languages of the chapter, one button each, and one to add each language it does not have yet. */
export function LanguageBar({ draft, current, english, readOnly, busy, onPick, onEnglish, onAdd }: {
  draft: Draft; current: string; english: boolean; readOnly: boolean; busy: string | null;
  onPick: (code: string) => void; onEnglish: () => void; onAdd: (code: string) => void;
}) {
  const own = draft.content.targetLanguage;
  const chosen = CHAPTER_LANGUAGES.filter((c) => c !== own && draft.translations?.[c]);
  const offered = CHAPTER_LANGUAGES.filter((c) => c !== own && !draft.translations?.[c]);
  return (
    <div className="lg-bar" role="group" aria-label={t("lgTitle")}>
      <button type="button" aria-pressed={current === "class" && !english} onClick={() => onPick("class")}>
        {named(own)} <span className="chip">{t("lgClass")}</span>
      </button>
      {own !== "en" && <button type="button" aria-pressed={current === "class" && english} onClick={onEnglish}>English</button>}
      {chosen.map((code) => {
        const state = stateOf(translationState(draft, code));
        return (
          <button type="button" key={code} aria-pressed={current === code} onClick={() => onPick(code)}>
            {named(code)} <span className={`chip ${state.cls}`}>{busy === code ? t("lgMaking") : state.text}</span>
          </button>
        );
      })}
      {!readOnly && own !== "en" && offered.map((code) => (
        <button type="button" key={code} className="lg-add" disabled={busy !== null} title={t("lgAddHelp")} onClick={() => onAdd(code)}>
          {busy === code ? t("lgMaking") : t("lgAdd", { name: named(code) })}
        </button>
      ))}
    </div>
  );
}

const SECTION: Record<string, Key> = {
  title: "lgSecTitle", sentences: "enSentences", pages: "tabPages", figures: "enFigures", equations: "enEquations", summary: "tileSummary",
  flashcards: "tileFlashcards", quiz: "tileQuiz", workedExamples: "enExamples", comparisonTables: "tileTables", qa: "tabQa", glossary: "tileGlossary",
  mindmap: "tileMindmap", speakers: "lgSecSpeakers", topics: "lgSecTopics", lesson: "tileLesson",
};

type Line = { path: string; source: string; problem: "" | "missing" | "stale" | "flagged"; label: string; correct: boolean; said?: LessonLine };

/** One line per piece of text, grouped by the part of the chapter it belongs to. */
function sections(draft: Draft, state: TranslationState): [string, Line[]][] {
  const out = new Map<string, Line[]>();
  const spoken = new Map((draft.lesson?.topics ?? []).flatMap((x) => [...x.lines, ...x.again]).map((l) => [l.id, l]));
  const speaker = (l: LessonLine) => draft.lesson!.speakers[l.speaker];
  const right = new Map(draft.study.quiz.map((q) => [q.id, `quiz/${q.id}/options/${q.correctOptionId}/text`]));
  for (const [path, source] of state.source) {
    const [section, id = "", ...rest] = path.split("/");
    const said = section === "lesson" ? spoken.get(id) : undefined;
    const line: Line = {
      path, source,
      problem: state.missing.has(path) ? "missing" : state.stale.has(path) ? "stale" : state.flagged.has(path) ? "flagged" : "",
      label: said ? `${speaker(said)} · ${id}` : [id, ...rest].filter(Boolean).join(" · "),
      correct: section === "quiz" && right.get(id) === path,
      said,
    };
    out.set(section, [...(out.get(section) ?? []), line]);
  }
  return [...out];
}

/** One language beside the English it was made from, for the teacher to check, correct and approve. */
export function LanguageEditor({ draft, code, update, readOnly, busy, basePath, onMake, onApprove, onRemove }: EditorProps & {
  code: string; busy: string | null; basePath: string;
  onMake: (code: string) => Promise<void>; onApprove: (code: string) => Promise<void>; onRemove?: (code: string) => Promise<void>;
}) {
  const state = translationState(draft, code);
  const block = draft.translations?.[code];
  const groups = sections(draft, state);
  const [only, setOnly] = useState(false);
  const [preview, setPreview] = useState(false);
  const [sure, setSure] = useState(false);
  const [open, setOpen] = useState<Set<string>>(() => new Set([(groups.find(([, lines]) => lines.some((l) => l.problem)) ?? groups[0])?.[0] ?? ""]));
  const [error, setError] = useState<unknown>(null);
  const player = useLinePlayer(`${basePath}/draft/lesson/speech`, setError, code);
  const name = ownName(code);
  const own = code === draft.content.targetLanguage;
  const toMake = state.missing.size + state.stale.size;
  const working = busy === code;

  const run = async (fn: () => Promise<void>) => { setError(null); player.stop(); try { await fn(); } catch (e) { setError(e); } };
  const summary = state.checked ? t("lgApprovedBy", { name: block?.checkedBy ?? "" })
    : !state.source.size ? t("lgNothingYet")
    : toMake ? t("lgCounts", { missing: state.missing.size, stale: state.stale.size })
    : state.flagged.size ? t("lgFlagged", { n: state.flagged.size })
    : t("lgReadIt", { name });

  return (
    <div className="tb lg">
      <Toolbar summary={summary}>
        {!readOnly && toMake > 0 && (
          <button type="button" className="primary" disabled={busy !== null} onClick={() => void run(() => onMake(code))}><Icon name="translate" size={16} /> {working ? t("lgMaking") : t("lgMake")}</button>
        )}
        {!readOnly && !state.checked && state.source.size > 0 && (
          <button type="button" className={toMake ? "small" : "primary"} disabled={toMake > 0 || busy !== null} onClick={() => void run(() => onApprove(code))}><Icon name="check" size={16} /> {t("lgApprove", { name })}</button>
        )}
        {!own && state.source.size > 0 && (
          <button type="button" className="small" aria-pressed={preview} onClick={() => setPreview(!preview)}><Icon name="eye" size={16} /> {preview ? t("lgBack") : t("tabPreview")}</button>
        )}
      </Toolbar>
      <p className="tb-help">{own ? t("lgLessonHelp", { name }) : t("lgHelp", { name })}</p>
      {error !== null && <ErrorAlert error={error} />}

      {preview ? <Preview draft={inLanguage(draft, code)} /> : (
        <>
          {state.source.size > 0 && (
            <label className="en-check">
              <input type="checkbox" checked={only} onChange={(e) => setOnly(e.target.checked)} />
              <span>{t("lgOnly")}{only && toMake + state.flagged.size === 0 && <span className="fx-hint">{t("lgNothingToCheck")}</span>}</span>
            </label>
          )}
          {groups.map(([section, all]) => {
            const lines = only ? all.filter((l) => l.problem) : all;
            if (!lines.length) return null;
            const left = all.filter((l) => l.problem).length;
            const shown = only || open.has(section);
            return (
              <section className="doc" key={section}>
                <h3 className="en-head">
                  <button type="button" className="en-toggle" aria-expanded={shown}
                    onClick={() => setOpen((s) => { const next = new Set(s); if (!next.delete(section)) next.add(section); return next; })}>
                    <Icon name="chevron" size={16} /> {t(SECTION[section])}
                  </button>
                  <span className={left ? "chip warn" : "chip"}>{left ? t("enLeft", { n: left, total: all.length }) : all.length === 1 ? t("enCountOne") : t("enCount", { total: all.length })}</span>
                </h3>
                {shown && (
                  <ol className="en-list">
                    {lines.map((line) => {
                      const value = block?.strings[line.path] ?? "";
                      const playing = player.now?.id === line.said?.id && !!line.said;
                      return (
                        <li key={line.path} className={line.problem ? "en-item attention" : "en-item"}>
                          <div className="lg-label">
                            {line.label && <span className="muted">{line.label}</span>}
                            {line.correct && <span className="chip ok">✓ {t("lgCorrect")}</span>}
                            {line.problem === "missing" && <span className="chip warn">{t("lgMissing")}</span>}
                            {line.problem === "stale" && <span className="chip warn">{t("lgStale")}</span>}
                            {line.problem === "flagged" && <span className="chip warn">{block?.flags?.[line.path]}</span>}
                            {line.said && value && (
                              <button type="button" className="small ghost" onClick={() => (playing ? player.stop() : void player.play([{ ...line.said!, text: value }]))}>
                                <Icon name="headphones" size={14} /> {playing ? t("lgStop") : t("lgListen")}
                              </button>
                            )}
                          </div>
                          <div className="en-pair">
                            <p lang="en">{line.source}</p>
                            {readOnly ? <p lang={code}>{value || <span className="muted">{t("emptyValue")}</span>}</p> : (
                              <textarea lang={code} rows={2} aria-label={`${name}: ${line.source.slice(0, 80)}`} value={value} readOnly={busy !== null}
                                onChange={(e) => update((d) => editTranslation(d, code, line.path, e.target.value))} />
                            )}
                          </div>
                        </li>
                      );
                    })}
                  </ol>
                )}
              </section>
            );
          })}
          {!readOnly && !own && onRemove && (
            <p className="lg-remove">
              {!sure ? <button type="button" className="small" onClick={() => setSure(true)}>{t("lgRemove", { name })}</button> : (
                <>
                  <span role="note">{t("lgRemoveSure", { name })}</span>
                  <button type="button" className="small danger" disabled={busy !== null} onClick={() => void run(() => onRemove(code))}>{t("lgRemove", { name })}</button>
                  <button type="button" className="small" onClick={() => setSure(false)}>{t("lgKeep")}</button>
                </>
              )}
            </p>
          )}
        </>
      )}
    </div>
  );
}
