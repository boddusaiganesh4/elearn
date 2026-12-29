import { useEffect, useRef, type ReactNode } from "react";
import { useAudio } from "../audio/AudioProvider";
import { t } from "../i18n";
import { coverIn, subjectOf } from "../lib/library";
import { lookStyle } from "../lib/look";
import { overScene } from "../lib/systemBars";
import { useApp } from "../state/app";
import { useSizeClass } from "../state/hooks";
import { Dock } from "./Footer";
import { Icon } from "./Icon";

interface Props {
  title: string;
  /** The title's heading level: h1 when the practice screen is the whole page. */
  heading?: "h1" | "h2";
  /** Gives the colours of its subject. */
  chapterId?: string;
  /** The whole page in the subject's colours, or only its top (a quiz). */
  room?: "deep" | "quiz";
  at?: number;
  /** How many there are. Without it the title stands at the top instead of the bar. */
  total?: number;
  /** Shown instead of "3 of 8". */
  count?: string;
  onClose: () => void;
  closeLabel?: string;
  /** Stays at the bottom: the main button, or how the answer went. */
  foot?: ReactNode;
  children: ReactNode;
}

/** The frame shared by the pages for one task: close, how far along, the task, and the main button. */
export function PracticeFrame({ title, heading: Heading = "h2", chapterId, room = "deep", at = 0, total, count, onClose, closeLabel, foot, children }: Props) {
  const { stop } = useAudio();
  const body = useRef<HTMLDivElement>(null);
  const { classes } = useApp();
  const phone = useSizeClass() === "compact";
  const now = Math.min(at, total ?? 0);
  useEffect(() => { if (total) stop(); }, [stop]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => void body.current?.scrollTo?.(0, 0), [at, count]);
  // The phone's own clock and signs stand on the colour.
  useEffect(() => {
    overScene(phone);
    return () => overScene(false);
  }, [phone]);
  return (
    <div className="practice look" data-room={room} style={lookStyle(subjectOf(classes, chapterId), chapterId ? coverIn(classes, chapterId) : undefined)}>
      <div className="practice-top">
        <button type="button" className="icon-btn ghost" onClick={onClose} aria-label={closeLabel ?? t("study.back")}>
          <Icon name={total ? "close" : "back"} />
        </button>
        {total ? (
          <>
            <div className="bar" role="progressbar" aria-label={title} aria-valuemin={0} aria-valuemax={total} aria-valuenow={now}>
              <span style={{ width: `${(now / total) * 100}%` }} />
            </div>
            <span className="practice-count">{count ?? t("player.pos", { n: Math.min(at + 1, total), total })}</span>
          </>
        ) : <Heading className="reader-name">{title}</Heading>}
        <Dock small />
      </div>
      {!!total && <Heading className="sr-only">{title}</Heading>}
      <div className="practice-body" ref={body}>{children}</div>
      {foot && <div className="practice-foot">{foot}</div>}
    </div>
  );
}
