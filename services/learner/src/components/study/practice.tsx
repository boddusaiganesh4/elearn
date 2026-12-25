/** The parts shared by flashcards, quiz and daily review (UI §7), so a student learns them once. */
import { useEffect, useId, useRef, type ReactNode } from "react";
import type { Ease, StoredCard } from "../../db/db";
import { t } from "../../i18n";
import type { SrsOptions } from "../../lib/srs";
import type { Flashcard, GlossaryTerm, QuizOption } from "../../lib/types";
import { Icon } from "../Icon";
import { Ring } from "../Ring";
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

/** The front of a card: a word on its own is shown large, with what is asked and its English name. */
export function CardFront({ card, term, lang }: { card: Flashcard; term?: GlossaryTerm; lang: string }) {
  const word = card.front.replace(/\s*\([^()]*\)$/, "");
  if (!term || word.toLowerCase() !== term.localized.toLowerCase()) return <p className="card-word">{card.front}</p>;
  return (
    <>
      <p className="card-cue" lang={document.documentElement.lang}>{t("practice.cue")}</p>
      <p className="card-word">{word}</p>
      {lang !== "en" && <p className="card-cue" lang="en">{term.en}</p>}
    </>
  );
}

interface FlipProps {
  /** Which card this is: another one starts on its front. */
  id: string;
  flipped: boolean;
  onFlip: () => void;
  onSwipe?: (known: boolean) => void;
  lang: string;
  /** How many cards come after this one: they show under it. */
  left?: number;
  /** Small words at the top of the front. */
  tag?: ReactNode;
  front: ReactNode;
  back: ReactNode;
}

/** A card that turns when tapped. Once turned it can be swiped: right for "I know it", left for "Still learning". */
export function FlipCard({ id, flipped, onFlip, onSwipe, left = 0, ...faces }: FlipProps) {
  const start = useRef<{ x: number; y: number } | null>(null);
  const swiped = useRef(false);
  return (
    <>
      <div
        className="flip-card"
        data-flipped={flipped || undefined}
        data-left={Math.min(2, left)}
        aria-live="polite"
        onPointerDown={(e) => {
          if (!e.currentTarget.contains(e.target as Node)) return; // in a panel opened from the card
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
          if (swiped.current || !e.currentTarget.contains(e.target as Node) || (e.target as HTMLElement).closest("button, a")) return;
          onFlip();
        }}
      >
        <Faces key={id} flipped={flipped} {...faces} />
      </div>
      <p className="flip-hint">{flipped && onSwipe && t("practice.swipe")}</p>
    </>
  );
}

function Faces({ flipped, lang, tag, front, back }: Pick<FlipProps, "flipped" | "lang" | "tag" | "front" | "back">) {
  // The answer is on the page only once it was asked for. It stays there while the card turns to its front again.
  const seen = useRef(false);
  if (flipped) seen.current = true;
  return (
    <div className="flip-in" lang={lang}>
      <div className="face" inert={flipped}>
        {tag && <span className="badge">{tag}</span>}
        {front}
        <p className="face-foot" lang={document.documentElement.lang}><Icon name="again" size={18} /> {t("practice.tap")}</p>
      </div>
      <div className="face face-back" inert={!flipped}>{seen.current && back}</div>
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
        <button type="button" className="btn glow" onClick={onFlip}>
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
    <div ref={ref} className="pair" role="group" aria-label={t("review.how_well")}>
      <button type="button" data-ease="again" className="btn" aria-keyshortcuts="1" onClick={() => onRate("again")}><Icon name="again" /> {t("practice.still")}</button>
      <button type="button" data-ease="good" className="btn" aria-keyshortcuts="2" onClick={() => onRate("good")}><Icon name="check" /> {t("practice.know")}</button>
    </div>
  );
}

interface QuestionProps {
  ref?: React.Ref<HTMLDivElement>;
  name: string;
  /** Small words over the question. */
  note: ReactNode;
  stem: string;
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

/** A question with its answers as whole rows lettered A to D. Each is a radio button underneath, so keyboards and screen readers work. */
export function Question({ ref, name, note, stem, options, lang, selected, onSelect, right, wrong, locked }: QuestionProps) {
  const id = useId();
  // How it went takes the lower part of the page: the answer stays in sight above it.
  const mark = useRef<HTMLLabelElement>(null);
  useEffect(() => void mark.current?.scrollIntoView?.({ block: "nearest" }), [right, wrong]);
  return (
    <div ref={ref} className="quiz-q" role="radiogroup" aria-labelledby={id} tabIndex={-1}>
      <div className="quiz-head">
        <p>{note}</p>
        <p id={id} className="quiz-stem" lang={lang}>{stem}</p>
      </div>
      {options.map((o, n) => {
        const isRight = right === o.id;
        const isWrong = wrong === o.id;
        return (
          <label key={o.id} ref={isRight || (isWrong && !right) ? mark : undefined} className={`opt${isRight ? " is-correct" : ""}${isWrong ? " is-wrong" : ""}`}>
            <input type="radio" name={name} value={o.id} checked={selected === o.id} disabled={locked} onChange={() => onSelect(o.id)} />
            <span className="opt-key" aria-hidden="true">{isRight ? <Icon name="check" /> : isWrong ? <Icon name="again" /> : String.fromCharCode(65 + n)}</span>
            <span className="grow">
              <span lang={lang}>{o.text}</span>
              {isRight && <span className="sr-only"> {t("quiz.correct_option")}</span>}
              {isWrong && right && <span className="sr-only"> {t("quiz.your_choice")}</span>}
            </span>
          </label>
        );
      })}
    </div>
  );
}

/** A hint is asked for first. */
export function Hint({ text, lang, shown, onShow }: { text: string; lang: string; shown: boolean; onShow: () => void }) {
  if (shown) return <p className="hint" lang={lang} role="note" aria-label={t("quiz.hint")}>{text}</p>;
  return <button type="button" className="link-btn with-icon" onClick={onShow}><Icon name="bulb" /> {t("quiz.hint")}</button>;
}

/** How an answer went, shown where the main button was, so it is never below the fold. */
export function Result({ right, title, children }: { right: boolean; title: string; children: ReactNode }) {
  return (
    <div className={`result ${right ? "good" : "look"}`} role="status">
      <p className="result-title"><i aria-hidden="true"><Icon name={right ? "check" : "again"} /></i>{title}</p>
      {children}
    </div>
  );
}

/** The end of a round: a ring with the number (or a tick when there was nothing to do), and what it means. */
export function Score({ n, total, title, children }: { n: number; total: number; title: ReactNode; children?: ReactNode }) {
  return (
    <div className="score">
      {total ? <Ring n={n} total={total} /> : <span className="read-tick"><Icon name="check" size={44} /></span>}
      {title}
      {children}
    </div>
  );
}
