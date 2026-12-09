"use client";

import { t } from "@/i18n";
import type { Paragraph } from "@/lib/types";

/** Citation chips plus a checklist to change which paragraphs are cited. */
export function ParagraphPicker({ id, value, paragraphs, onChange, disabled }: { id: string; value: string[]; paragraphs: Paragraph[]; onChange: (v: string[]) => void; disabled?: boolean }) {
  const toggle = (pid: string) => onChange(value.includes(pid) ? value.filter((x) => x !== pid) : [...value, pid].sort());
  return (
    <div className="field">
      <span id={`${id}-l`}><strong>{t("citations")}:</strong> </span>
      {value.length === 0 ? <span className="chip bad">Missing: choose at least one</span> : value.map((v, i) => <span className="cite" key={v} aria-label={`Source ${i + 1}: paragraph ${v}`}>{v}</span>)}
      <details>
        <summary>{t("pickParagraphs")}</summary>
        <div role="group" aria-labelledby={`${id}-l`}>
          {paragraphs.map((p) => (
            <label key={p.id} style={{ fontWeight: 400 }}>
              <input type="checkbox" disabled={disabled} checked={value.includes(p.id)} onChange={() => toggle(p.id)} /> {p.id}: <span lang="en">{p.sentences[0]?.source.slice(0, 60)}</span>
            </label>
          ))}
        </div>
      </details>
    </div>
  );
}
