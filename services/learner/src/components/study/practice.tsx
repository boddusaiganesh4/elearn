/** The parts shared by flashcards, quiz and daily review (UI §7), so a student learns them once. */
import { useEffect, useRef, type ReactNode } from "react";
import type { Ease, StoredCard } from "../../db/db";
import { t } from "../../i18n";
import type { SrsOptions } from "../../lib/srs";
import type { QuizOption } from "../../lib/types";
import { Icon } from "../Icon";
import { Ratings } from "./Ratings";

/** A short buzz for an answer or a rating, unless switched off in Settings. */
export function buzz(on: boolean | undefined, kind: "right" | "wrong" | "tap"): void {
  if (on === false) return;
  navigator.vibrate?.(kind === "right" ? 25 : kind === "wrong" ? [20, 60, 20] : 15);
}

export function PrevButton({ label, onClick }: { label: string; onClick: () => void }) {
  return (
    <button type="button" className="btn ghost prev-btn" onClick={onClick} aria-label={label}>
      <Icon name="back" size={20} />
      <small aria-hidden="true">{t("practice.prev")}</small>
    </button>
  );
}

/** "Previous" sits beside the main button from the second item on. */
export function NavRow({ prev, children }: { prev?: ReactNode; children: ReactNode }) {
  return (
    <div className="navrow">
      {prev}
      {children}
    </div>
  );
}

/** A card that turns when tapped. Once turned it can be swiped: right for "I know it", left for "Still learning". */
export function FlipCard({ flipped, onFlip, onSwipe, lang, children }: { flipped: boolean; onFlip: () => void; onSwipe?: (known: boolean) => void; lang: string; children: ReactNode }) {
  const start = useRef<{ x: number; y: number } | null>(null);
  const swiped = useRef(false);
  return (
    <div
      className="card flip-card"
      data-flipped={flipped || undefined}
      onPointerDown={(e) => {
        start.current = { x: e.clientX, y: e.clientY };
        swiped.current = false;
      }}
      onPointerUp={(e) => {
        const from = start.current;
        start.current = null;
        if (!from || !flipped || !onSwipe) return;
        const dx = e.clientX - from.x;
        if (Math.abs(dx) < 70 || Math.abs(dx) < Math.abs(e.clientY - from.y) * 1.5) return;
        swiped.current = true;
        onSwipe(dx > 0);
      }}
      onClick={(e) => {
        if (swiped.current || (e.target as HTMLElement).closest("button, a")) return;
        onFlip();
      }}
    >
      <div className="flip-text" lang={lang} aria-live="polite">
        {children}
      </div>
      <p className="muted small flip-hint">{flipped ? (onSwipe ? t("practice.swipe") : "") : t("practice.tap")}</p>
    </div>
  );
}

interface RecallFootProps {
  flipped: boolean;
  onFlip: () => void;
  onRate: (e: Ease) => void;
  prev?: ReactNode;
  /** Again, Hard, Good and Easy instead of two buttons. */
  four: boolean;
  card: StoredCard | undefined;
  opts: SrsOptions;
  uiLang: string;
}

/** Under a card: "Show answer", then how well it was remembered. */
export function RecallFoot({ flipped, onFlip, onRate, prev, four, card, opts, uiLang }: RecallFootProps) {
  const ratings = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (flipped) ratings.current?.querySelector<HTMLButtonElement>('[data-ease="good"]')?.focus({ preventScroll: true });
  }, [flipped]);
  if (!flipped) {
    return (
      <NavRow prev={prev}>
        <button type="button" className="btn" onClick={onFlip}>
          {t("review.show")}
        </button>
      </NavRow>
    );
  }
  if (four) {
    return (
      <>
        <Ratings ref={ratings} prev={card} opts={opts} onRate={onRate} uiLang={uiLang} />
        {prev}
      </>
    );
  }
  return (
    <NavRow prev={prev}>
      <TwoRatings ref={ratings} onRate={onRate} />
    </NavRow>
  );
}

/** "Still learning" is saved as Again and "I know it" as Good. Keys 1 and 2. */
function TwoRatings({ onRate, ref }: { onRate: (e: Ease) => void; ref: React.RefObject<HTMLDivElement | null> }) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement | null;
      if (e.altKey || e.ctrlKey || e.metaKey || el?.closest("input, textarea, select, [contenteditable]")) return;
      if (e.key !== "1" && e.key !== "2") return;
      e.preventDefault();
      onRate(e.key === "1" ? "again" : "good");
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onRate]);
  return (
    <div ref={ref} className="two-ratings" role="group" aria-label={t("review.how_well")}>
      <button type="button" data-ease="again" className="btn rate-again" aria-keyshortcuts="1" onClick={() => onRate("again")}>
        <span aria-hidden="true">↻ </span>
        {t("practice.still")}
      </button>
      <button type="button" data-ease="good" className="btn rate-good" aria-keyshortcuts="2" onClick={() => onRate("good")}>
        <span aria-hidden="true">✓ </span>
        {t("practice.know")}
      </button>
    </div>
  );
}

interface OptionsProps {
  name: string;
  options: QuizOption[];
  lang: string;
  selected: string | null;
  onSelect: (id: string) => void;
  /** The right answer, once it may be shown. */
  right?: string | null;
  /** A choice that was wrong. */
  wrong?: string | null;
  locked?: boolean;
}

/** Answers as whole rows lettered A to D. Each is a radio button underneath, so keyboards and screen readers work. */
export function Options({ name, options, lang, selected, onSelect, right, wrong, locked }: OptionsProps) {
  return (
    <>
      {options.map((o, n) => {
        const isRight = right === o.id;
        const isWrong = wrong === o.id;
        return (
          <label key={o.id} className={`opt${isRight ? " is-correct" : ""}${isWrong ? " is-wrong" : ""}`}>
            <input type="radio" name={name} value={o.id} checked={selected === o.id} disabled={locked} onChange={() => onSelect(o.id)} />
            <span className="opt-key" aria-hidden="true">{isRight ? "✓" : isWrong ? "↻" : String.fromCharCode(65 + n)}</span>
            <span className="opt-text">
              <span lang={lang}>{o.text}</span>
              {isRight && <strong className="tag ok"> ✓ {t("quiz.correct_option")}</strong>}
              {isWrong && right && <span className="tag warn"> ✗ {t("quiz.your_choice")}</span>}
            </span>
          </label>
        );
      })}
    </>
  );
}

/** How an answer went, shown where the main button was, so it is never below the fold. */
export function Result({ right, title, children }: { right: boolean; title: string; children: ReactNode }) {
  return (
    <div className={`result ${right ? "good" : "look"}`} role="status">
      <p className="result-title">
        <span aria-hidden="true">{right ? "✓ " : "↻ "}</span>
        {title}
      </p>
      {children}
    </div>
  );
}
