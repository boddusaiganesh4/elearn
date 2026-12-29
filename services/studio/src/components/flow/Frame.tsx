"use client";

/** The frame every step of a chapter shares: the header with the line of steps, and one bar with the next thing to do. */
import { useEffect, useRef, type CSSProperties, type ReactNode } from "react";
import { Art, coverVars, Swatch, type Cover } from "@/components/flow/Cover";
import { Icon } from "@/components/icons";
import { t, type Key } from "@/i18n";
import { STEPS, type View } from "@/lib/web/flow";

const WORDS: Record<(typeof STEPS)[number], [Key, Key]> = {
  sources: ["flSources", "flSourcesSub"], draft: ["flDraft", "flDraftSub"], review: ["flReview", "flReviewSub"], approve: ["flApprove", "flApproveSub"],
  build: ["flBuild", "flBuildSub"], preview: ["flPreview", "flPreviewSub"], publish: ["flPublish", "flPublishSub"],
};

/** The seven steps as one line that fills up as the chapter moves along. */
export function Journey({ view, done, busy, canOpen, onOpen }: { view: View; done: number; busy: boolean; canOpen: (view: View) => boolean; onOpen: (view: View) => void }) {
  const list = useRef<HTMLOListElement>(null);
  const filled = Math.min(STEPS.length - 1, done);
  // On a narrow screen the line scrolls: keep the step on screen in view.
  // Only the line may move: scrollIntoView would also push the header around it sideways.
  useEffect(() => {
    const line = list.current;
    const now = line?.querySelector<HTMLElement>(".is-now");
    if (!line || !now || line.scrollWidth <= line.clientWidth) return;
    line.scrollLeft += now.getBoundingClientRect().left - line.getBoundingClientRect().left - (line.clientWidth - now.offsetWidth) / 2;
  }, [view]);
  return (
    <ol className="fl-journey" ref={list} aria-label={t("workflow")} style={{ "--fill": filled / (STEPS.length - 1) } as CSSProperties}>
      {STEPS.map((step, n) => {
        const now = step === view;
        const past = !now && n < done;
        const open = now || canOpen(step);
        return (
          <li key={step} className={`${now ? "is-now" : past ? "is-done" : "is-next"}${now && busy ? " is-busy" : ""}`}>
            <button type="button" disabled={!open} aria-current={now ? "step" : undefined} onClick={() => onOpen(step)}>
              <span className="j-dot" aria-hidden="true">{past ? <Icon name="tick" size={16} /> : n + 1}</span>
              <span className="j-words">
                <b>{t(WORDS[step][0])}</b>
                <small>{t(WORDS[step][1])}</small>
              </span>
              {past && <span className="sr-only">: {t("checkDone")}</span>}
            </button>
          </li>
        );
      })}
    </ol>
  );
}

export function FlowHero({ cover, fallback, crumbs, title, sub, pill, ok, actions, children }: {
  /** The chapter's cover once it has a file. */
  cover: Cover | null;
  /** The subject's colour until then. */
  fallback: Cover;
  crumbs?: ReactNode;
  title: string;
  sub?: string;
  pill: string;
  ok?: boolean;
  actions?: ReactNode;
  children?: ReactNode;
}) {
  return (
    <header className="fl-hero" style={coverVars(cover ?? fallback)}>
      {cover && <Art name={cover.art} className="fl-hero-art" />}
      {crumbs}
      <div className="fl-hero-top">
        <Swatch cover={cover} className="mine" />
        <div className="fl-names">
          {sub && <p className="fl-sub">{sub}</p>}
          <div className="fl-title">
            <h1>{title}</h1>
            <span className={`fl-pill${ok ? " ok" : ""}`} role="status"><i aria-hidden="true" />{pill}</span>
          </div>
        </div>
        <div className="fl-actions">{actions}</div>
      </div>
      {children}
    </header>
  );
}

/** Going back on the left, the next thing to do on the right. */
export function ActionBar({ back, next, children }: { back?: ReactNode; next?: ReactNode; children?: ReactNode }) {
  return (
    <div className="fl-bar">
      <div className="fl-bar-back">{back}</div>
      <div className="fl-bar-mid">{children}</div>
      <div className="fl-bar-next">{next}</div>
    </div>
  );
}

export const BackButton = ({ children, onClick }: { children: ReactNode; onClick: () => void }) => (
  <button type="button" className="fl-quiet" onClick={onClick}><Icon name="arrow" size={16} className="fl-flip" />{children}</button>
);
