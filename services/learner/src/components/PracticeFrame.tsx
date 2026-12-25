import { useEffect, type ReactNode } from "react";
import { useAudio } from "../audio/AudioProvider";
import { t } from "../i18n";
import { Dock } from "./Footer";
import { Icon } from "./Icon";

interface Props {
  title: string;
  /** The title's heading level: h1 when the practice screen is the whole page. */
  heading?: "h1" | "h2";
  at: number;
  total: number;
  /** Shown instead of "3 / 8". */
  count?: string;
  onClose: () => void;
  closeLabel?: string;
  /** Stays at the bottom: the main button, or how the answer went. */
  foot?: ReactNode;
  children: ReactNode;
}

/** The frame shared by practice screens: close, how far along, one task, and the main button. */
export function PracticeFrame({ title, heading: Heading = "h2", at, total, count, onClose, closeLabel, foot, children }: Props) {
  const { stop } = useAudio();
  useEffect(() => stop(), [stop]);
  return (
    <div className="practice">
      <div className="practice-top">
        <button type="button" className="icon-btn ghost" onClick={onClose} aria-label={closeLabel ?? t("study.back")}>
          <Icon name="close" />
        </button>
        <div className="practice-bar" role="progressbar" aria-label={title} aria-valuemin={0} aria-valuemax={total} aria-valuenow={Math.min(at, total)}>
          <span style={{ width: `${total ? (Math.min(at, total) / total) * 100 : 0}%` }} />
        </div>
        <span className="muted small practice-count">{count ?? `${Math.min(at + 1, total)} / ${total}`}</span>
        <Dock small />
      </div>
      <Heading className="sr-only">{title}</Heading>
      <div className="practice-body">{children}</div>
      {foot && <div className="practice-foot">{foot}</div>}
    </div>
  );
}
