"use client";

import { createContext, useContext, useState } from "react";
import { t } from "@/i18n";
import { kindLabel } from "@/components/ChapterParts";
import { FigureImage } from "@/components/FigureImage";
import { OriginalButton, useBook } from "@/components/PageViewer";
import { Icon } from "@/components/icons";
import { plainText } from "@/lib/web/markers";
import type { Paragraph } from "@/lib/types";
import { shortId } from "@/lib/web/labels";

/** Takes the teacher to a place in the chapter text; provided by the chapter workspace. */
export const JumpContext = createContext<((paragraphId: string, sentenceId?: string) => void) | null>(null);

const english = (p: Paragraph) => p.sentences.map((s) => s.source).join(" ");

/**
 * The paragraphs an item is built from. A chip opens the passage right there (English and translation), so the teacher
 * can check the item without leaving the tab; with `onChange` paragraphs can be added (by their words) and removed.
 */
export function ParagraphPicker({ id, value, paragraphs, language, onChange, disabled }: {
  id: string; value: string[]; paragraphs: Paragraph[]; language: string; onChange?: (v: string[]) => void; disabled?: boolean;
}) {
  const jump = useContext(JumpContext);
  const book = useBook();
  const pageOf = (n?: number) => book?.pages.find((p) => p.n === n)?.label;
  const [open, setOpen] = useState<string | null>(null);
  const [picking, setPicking] = useState(false);
  const [query, setQuery] = useState("");
  const editable = !!onChange && !disabled;
  const order = (ids: string[]) => paragraphs.map((p) => p.id).filter((x) => ids.includes(x));
  const toggle = (pid: string) => onChange?.(value.includes(pid) ? value.filter((x) => x !== pid) : order([...value, pid]));
  const shown = open && value.includes(open) ? paragraphs.find((p) => p.id === open) : undefined;
  const q = query.trim().toLowerCase();
  const found = paragraphs.filter((p) => !q || `${p.id} ${shortId(p.id)} ${english(p)} ${p.sentences.map((s) => s.standard).join(" ")}`.toLowerCase().includes(q));

  return (
    <div className="src-box" role="group" aria-labelledby={`${id}-l`}>
      <div className="src-head">
        <span id={`${id}-l`} className="src-label">{t("citations")}</span>
        {value.map((v) => (
          <button type="button" key={v} className="src-chip" aria-expanded={shown?.id === v} aria-label={t("sourceShow", { id: shortId(v) })} onClick={() => setOpen(open === v ? null : v)}>{shortId(v)}</button>
        ))}
        {value.length === 0 && <span className="chip bad">{t("sourceMissing")}</span>}
        {editable && (
          <button type="button" className="src-add" aria-expanded={picking} onClick={() => setPicking(!picking)}>
            {picking ? t("sourceDone") : <><Icon name="plus" size={14} /> {t("sourceEdit")}</>}
          </button>
        )}
      </div>

      {shown && (
        <blockquote className="src-quote">
          <p className="src-meta">{shortId(shown.id)} · {kindLabel(shown.kind)}{pageOf(shown.page) ? ` · ${t("pageN", { p: pageOf(shown.page)! })}` : ""}</p>
          <p lang="en">{english(shown)}</p>
          <p lang={language}>{plainText(shown.sentences.map((s) => s.standard).join(" "))}</p>
          {shown.kind === "figure" && <FigureImage id={shown.figureId} alt="" />}
          <div className="src-actions">
            <OriginalButton page={shown.page} />
            {jump && <button type="button" className="small" onClick={() => jump(shown.id)}>{t("sourceOpen")}</button>}
            {editable && <button type="button" className="small danger" onClick={() => toggle(shown.id)}>{t("sourceRemove")}</button>}
          </div>
        </blockquote>
      )}

      {picking && editable && (
        <div className="src-pick">
          <input type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder={t("sourceSearch")} aria-label={t("sourceSearch")} />
          <ul>
            {found.map((p) => (
              <li key={p.id}>
                <label>
                  <input type="checkbox" checked={value.includes(p.id)} onChange={() => toggle(p.id)} />
                  <strong>{shortId(p.id)}</strong>
                  <span lang="en">{english(p)}</span>
                </label>
              </li>
            ))}
            {found.length === 0 && <li className="muted">{t("noMatches")}</li>}
          </ul>
        </div>
      )}
    </div>
  );
}
