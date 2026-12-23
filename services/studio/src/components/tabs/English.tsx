"use client";

import { useState } from "react";
import { t, type Key } from "@/i18n";
import { ErrorAlert } from "@/components/common";
import type { EditorProps } from "@/components/editors";
import { Icon } from "@/components/icons";
import { Toolbar } from "@/components/tabs/kit";
import { editEnglish, englishState, entries, needs, SECTIONS, type Need, type Section } from "@/lib/english";
import { plainText } from "@/lib/web/markers";

type Path = (string | number)[];
type Leaf = { path: Path; source: string };

/** Every piece of class-language text of an item that needs English, in reading order. */
function leaves(value: unknown, path: Path = []): Leaf[] {
  if (typeof value === "string") return value.trim() && path[path.length - 1] !== "id" ? [{ path, source: value }] : [];
  if (Array.isArray(value)) return value.flatMap((v, i) => leaves(v, [...path, i]));
  return Object.entries(value as object).flatMap(([k, v]) => leaves(v, [...path, k]));
}
const at = (value: unknown, path: Path): string => {
  const found = path.reduce<unknown>((v, k) => (v as Record<string | number, unknown> | undefined)?.[k], value);
  return typeof found === "string" ? found : "";
};
function put(entry: object, path: Path, text: string) {
  const parent = path.slice(0, -1).reduce<unknown>((v, k) => (v as Record<string | number, unknown>)[k], entry);
  (parent as Record<string | number, unknown>)[path[path.length - 1]] = text;
}

const SECTION_NAME: Record<Section, Key> = {
  sentences: "enSentences", summary: "tileSummary", glossary: "tileGlossary", mindmap: "tileMindmap", flashcards: "tileFlashcards", quiz: "tileQuiz",
  qa: "tabQa", workedExamples: "enExamples", comparisonTables: "tileTables", pages: "tabPages", figures: "enFigures", equations: "enEquations",
};
const FIELD_NAME: Record<string, Key> = {
  simple: "enSimple", text: "enText", definition: "enDefinition", example: "enExample", label: "enLabel", front: "enFront", back: "enBack",
  stem: "enStem", hint: "enHint", explanation: "enExplanation", options: "enOption", ifChosen: "enIfChosen", questions: "enQuestion",
  answer: "enAnswer", title: "enTitle", steps: "enStep", columns: "enColumn", rows: "enCell", alt: "enAlt", longDescription: "enLong", spoken: "enLine",
};

function fieldName(path: Path): string {
  const [head] = path as [string];
  if (head === "options") return t(path[2] === "ifChosen" ? "enIfChosen" : "enOption", { n: Number(path[1]) + 1 });
  if (head === "rows") return t("enCell", { row: Number(path[1]) + 1, column: Number(path[2]) + 1 });
  return t(FIELD_NAME[head], { n: Number(path[1] ?? 0) + 1 });
}

/** The chapter in English: what the AI wrote, beside the text it came from, for the teacher to check before students see it. */
export function EnglishEditor({ draft, update, readOnly, busy, onMake }: EditorProps & { busy: boolean; onMake: () => Promise<void> }) {
  const lang = draft.content.targetLanguage;
  const state = englishState(draft);
  const all = needs(draft);
  const have = entries(draft.english);
  const problem = (n: Need) => (state.missing.has(n.key) ? "missing" : state.stale.has(n.key) ? "stale" : "");
  const [open, setOpen] = useState<Set<Section>>(() => new Set(SECTIONS.filter((s) => all.some((n) => n.section === s && problem(n))).slice(0, 1)));
  const [error, setError] = useState<unknown>(null);
  const toDo = state.missing.size + state.stale.size;

  async function make() {
    setError(null);
    try { await onMake(); } catch (e) { setError(e); }
  }

  return (
    <div className="tb">
      <Toolbar summary={state.checked ? t("enReady") : state.missing.size || state.stale.size ? t("enCounts", { missing: state.missing.size, stale: state.stale.size }) : t("enReadIt")}>
        {!readOnly && toDo > 0 && (
          <button type="button" className="primary" disabled={busy} onClick={() => void make()}><Icon name="translate" size={16} /> {busy ? t("enMaking") : t("enMake")}</button>
        )}
      </Toolbar>
      <p className="tb-help">{t("enHelp")}</p>
      {error !== null && <ErrorAlert error={error} />}
      <label className="en-check">
        <input type="checkbox" checked={state.checked} disabled={readOnly || state.missing.size > 0}
          onChange={(e) => update((d) => { if (!d.english) return; if (e.target.checked) d.english.checked = true; else delete d.english.checked; })} />
        <span>{t("enCheck")}{state.missing.size > 0 && <span className="fx-hint">{t("enCheckBlocked")}</span>}</span>
      </label>

      {SECTIONS.map((section) => {
        const items = all.filter((n) => n.section === section);
        if (!items.length) return null;
        const left = items.filter(problem).length;
        const shown = open.has(section);
        return (
          <section className="doc" key={section}>
            <h3 className="en-head">
              <button type="button" className="en-toggle" aria-expanded={shown}
                onClick={() => setOpen((s) => { const next = new Set(s); if (!next.delete(section)) next.add(section); return next; })}>
                <Icon name="chevron" size={16} /> {t(SECTION_NAME[section])}
              </button>
              <span className={left ? "chip warn" : "chip"}>{left ? t("enLeft", { n: left, total: items.length }) : items.length === 1 ? t("enCountOne") : t("enCount", { total: items.length })}</span>
            </h3>
            {shown && (
              <ol className="en-list">
                {items.map((need) => {
                  const entry = have.get(need.key);
                  const flag = problem(need);
                  return (
                    <li key={need.key} className={flag ? "en-item attention" : "en-item"}>
                      {flag && <span className="chip warn">{t(flag === "missing" ? "enMissing" : "enStale")}</span>}
                      {leaves(need.shape).map((leaf) => {
                        const id = `en-${need.key}-${leaf.path.join("-")}`;
                        const label = fieldName(leaf.path);
                        const value = at(entry, leaf.path);
                        return (
                          <div className="en-pair" key={id}>
                            <p lang={section === "sentences" ? "en" : lang}>{plainText(leaf.source)}</p>
                            {readOnly ? <p lang="en">{value || <span className="muted">{t("emptyValue")}</span>}</p> : (
                              <textarea id={id} lang="en" rows={2} aria-label={`${label} — ${t(SECTION_NAME[section])}`} placeholder={label} value={value}
                                onChange={(e) => update((d) => editEnglish(d, need, (x) => put(x, leaf.path, e.target.value)))} />
                            )}
                          </div>
                        );
                      })}
                    </li>
                  );
                })}
              </ol>
            )}
          </section>
        );
      })}
    </div>
  );
}
