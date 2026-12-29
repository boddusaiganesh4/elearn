"use client";

/** One editable piece of text in the chosen language, with the English under it and what is wrong with it. */
import { createContext, useContext, useLayoutEffect, useRef, useState } from "react";
import { Marked } from "@/components/editors";
import { Icon } from "@/components/icons";
import { t } from "@/i18n";
import { plainText } from "@/lib/web/markers";
import { canType, lineValue, setLine, type Issue } from "@/lib/web/reviewLines";
import type { Draft } from "@/lib/types";

export type Review = {
  draft: Draft;
  /** The language being looked at; the class language is named by its own code. */
  code: string;
  own: string;
  english: Map<string, string>;
  issues: Map<string, Issue>;
  /** Show the English under each line. */
  compare: boolean;
  readOnly: boolean;
  update: (fn: (d: Draft) => void) => void;
};

export const ReviewContext = createContext<Review | null>(null);
export function useReview(): Review {
  const review = useContext(ReviewContext);
  if (!review) throw new Error("useReview outside the review screen");
  return review;
}

/** A simple sentence shows the note on the sentence it was made from. */
export const issueFor = ({ issues, code, own }: Review, path: string) =>
  issues.get(path) ?? (code === own && path.startsWith("sentences/") && path.endsWith("/simple") ? issues.get(path.replace(/simple$/, "standard")) : undefined);

export function Field({ path, size, id, label, onFocus }: {
  path: string;
  size?: "big" | "small";
  id?: string;
  /** What this line is, for a screen reader. */
  label: string;
  onFocus?: () => void;
}) {
  const review = useReview();
  const { draft, code, english, compare, readOnly, update } = review;
  const value = lineValue(draft, code, path);
  const source = english.get(path);
  const issue = issueFor(review, path);
  const can = !readOnly && canType(draft, code, path);
  const [typing, setTyping] = useState(false);
  const box = useRef<HTMLTextAreaElement>(null);

  useLayoutEffect(() => {
    const el = box.current;
    if (!typing || !el) return;
    el.focus({ preventScroll: true });
    el.setSelectionRange(el.value.length, el.value.length);
  }, [typing]);
  // The box grows with its text.
  useLayoutEffect(() => {
    const el = box.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${el.scrollHeight}px`;
  }, [value, typing]);

  return (
    <div className={`rv-f${size ? ` ${size}` : ""}${issue ? " issue" : ""}${can ? " can" : ""}`} data-path={path}>
      {typing && can ? (
        <textarea ref={box} id={id} className="v" lang={code} rows={1} aria-label={label} value={value}
          onChange={(e) => update((d) => setLine(d, code, path, e.target.value))} onBlur={() => setTyping(false)}
          onKeyDown={(e) => { if (e.key === "Escape") { e.preventDefault(); e.currentTarget.blur(); } }} />
      ) : (
        <div id={id} className="v" lang={code} tabIndex={can ? 0 : undefined} role={can ? "textbox" : undefined}
          aria-label={can ? `${label}: ${plainText(value)}` : undefined} onFocus={() => { onFocus?.(); if (can) setTyping(true); }} onClick={() => { if (can) setTyping(true); }}>
          {value ? <Marked text={value} /> : <span className="muted">{t("emptyValue")}</span>}
        </div>
      )}
      {compare && code !== "en" && source && <div className="ref" lang="en">{source}</div>}
      {issue && (
        <div className="why">
          <span>{issue.why}</span>
          {issue.fix && !readOnly && (
            <button type="button" onClick={() => update((d) => issue.fix!(d))}><Icon name="check" size={14} /> {t(issue.label ?? "rvLooksRight")}</button>
          )}
        </div>
      )}
    </div>
  );
}
