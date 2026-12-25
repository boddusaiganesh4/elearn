"use client";

/** Pieces shared by the study-material tabs: the toolbar, the list-and-detail layout and fields that read as text when locked. */
import { useState } from "react";
import { t } from "@/i18n";
import { Icon } from "@/components/icons";
import { splitMarkers } from "@/lib/web/markers";
import type { Draft } from "@/lib/types";

/** Text with its glossary words underlined; the meaning shows on hover. */
export function Rich({ text, draft, lang }: { text: string; draft: Draft; lang: string }) {
  return (
    <span lang={lang}>
      {splitMarkers(text).map((p, i) => {
        const term = p.termId ? draft.glossary.terms.find((x) => x.id === p.termId) : undefined;
        return term ? <span className="term" key={i} title={term.definition}>{p.text}</span> : <span key={i}>{p.text}</span>;
      })}
    </span>
  );
}

/** A labelled field. When nothing can be edited it is set as reading text, not as a greyed-out box. */
export function Text({ id, label, value, onChange, readOnly, lang, multiline, draft, hint, maxLength }: {
  id: string; label: string; value: string; onChange: (v: string) => void; readOnly: boolean; lang?: string; multiline?: boolean; draft?: Draft; hint?: string; maxLength?: number;
}) {
  if (readOnly) {
    return (
      <div className="fx read">
        <span className="fx-label">{label}</span>
        <p>{!value ? <span className="muted">{t("emptyValue")}</span> : draft ? <Rich text={value} draft={draft} lang={lang ?? "en"} /> : <span lang={lang}>{value}</span>}</p>
      </div>
    );
  }
  return (
    <div className="fx">
      <label className="fx-label" htmlFor={id}>{label}</label>
      {multiline
        ? <textarea id={id} lang={lang} value={value} maxLength={maxLength} aria-describedby={hint ? `${id}-h` : undefined} onChange={(e) => onChange(e.target.value)} />
        : <input id={id} lang={lang} value={value} maxLength={maxLength} aria-describedby={hint ? `${id}-h` : undefined} onChange={(e) => onChange(e.target.value)} />}
      {hint && <p id={`${id}-h`} className="fx-hint">{hint}</p>}
    </div>
  );
}

export function Segmented<T extends string>({ label, value, options, onChange }: { label: string; value: T; options: [T, React.ReactNode][]; onChange: (v: T) => void }) {
  return (
    <div className="seg" role="group" aria-label={label}>
      {options.map(([v, text]) => <button type="button" key={v} aria-pressed={value === v} onClick={() => onChange(v)}>{text}</button>)}
    </div>
  );
}

export function Search({ label, value, onChange }: { label: string; value: string; onChange: (v: string) => void }) {
  return (
    <span className="tb-search">
      <Icon name="search" size={16} />
      <input type="search" value={value} onChange={(e) => onChange(e.target.value)} placeholder={label} aria-label={label} />
    </span>
  );
}

/** One line above a tab: what is here, then whatever narrows or acts on it. */
export function Toolbar({ summary, children }: { summary: React.ReactNode; children?: React.ReactNode }) {
  return (
    <div className="tb-bar">
      <p className="tb-summary">{summary}</p>
      {children && <div className="tb-controls">{children}</div>}
    </div>
  );
}

export function Empty({ children }: { children: React.ReactNode }) {
  return <p className="tb-empty">{children}</p>;
}

export type Entry = { id: string; title: React.ReactNode; sub?: React.ReactNode; mark?: React.ReactNode; /** Shown in place of its number. */ n?: string | number };

/**
 * The list on the left, the chosen item on the right, with previous and next. In a narrow column the list becomes a
 * strip across the top. Up and down move through the list from the keyboard.
 */
export function ListDetail({ label, entries, selected, onSelect, noun, children }: {
  label: string; entries: Entry[]; selected: string; onSelect: (id: string) => void; noun: string; children: React.ReactNode;
}) {
  const at = entries.findIndex((e) => e.id === selected);
  const go = (i: number, focus: boolean) => {
    const next = entries[i];
    if (!next) return;
    onSelect(next.id);
    if (focus) setTimeout(() => document.getElementById(`ld-${next.id}`)?.focus(), 0);
  };
  return (
    <div className="ld">
      <ul className="ld-list" aria-label={label}
        onKeyDown={(e) => {
          if (e.key === "ArrowDown" || e.key === "ArrowRight") { e.preventDefault(); go(at + 1, true); }
          else if (e.key === "ArrowUp" || e.key === "ArrowLeft") { e.preventDefault(); go(at - 1, true); }
        }}>
        {entries.map((e, i) => (
          <li key={e.id}>
            <button type="button" id={`ld-${e.id}`} aria-current={e.id === selected ? "true" : undefined} onClick={() => onSelect(e.id)}>
              <span className="ld-n" aria-hidden="true">{e.n ?? i + 1}</span>
              <span className="ld-text">
                <span className="ld-title">{e.title}</span>
                {e.sub && <span className="ld-sub">{e.sub}</span>}
              </span>
              {e.mark}
            </button>
          </li>
        ))}
      </ul>
      <div className="ld-detail">
        {at >= 0 && (
          <div className="ld-pager">
            <span aria-live="polite">{t("itemOf", { noun, n: at + 1, total: entries.length })}</span>
            <span>
              <button type="button" className="ld-step prev" disabled={at === 0} onClick={() => go(at - 1, false)} aria-label={t("prevItem", { noun })}><Icon name="chevron" size={18} /></button>
              <button type="button" className="ld-step next" disabled={at === entries.length - 1} onClick={() => go(at + 1, false)} aria-label={t("nextItem", { noun })}><Icon name="chevron" size={18} /></button>
            </span>
          </div>
        )}
        {children}
      </div>
    </div>
  );
}

/** Which item is open: the one picked, or the first that is still in the list. */
export function useSelected(ids: string[]): [string, (id: string) => void] {
  const [picked, setPicked] = useState("");
  return [ids.includes(picked) ? picked : ids[0] ?? "", setPicked];
}
