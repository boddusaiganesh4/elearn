import { useEffect, useMemo } from "react";
import type { Ease, StoredCard } from "../../db/db";
import { t } from "../../i18n";
import { EASES, formatInterval, preview, type SrsOptions } from "../../lib/srs";

/** The four FSRS ratings, each labelled with when the item would come back. Keys 1 to 4 rate while it is on screen. */
export const Ratings = ({ prev, opts, onRate, uiLang, ref }: { prev: StoredCard | undefined; opts: SrsOptions; onRate: (e: Ease) => void; uiLang: string; ref?: React.RefObject<HTMLDivElement | null> }) => {
  const next = useMemo(() => preview(prev, Date.now(), opts), [prev, opts]);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement | null;
      if (e.altKey || e.ctrlKey || e.metaKey || el?.closest("input, textarea, select, [contenteditable]")) return;
      const i = ["1", "2", "3", "4"].indexOf(e.key);
      if (i >= 0) {
        e.preventDefault();
        onRate(EASES[i]);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onRate]);
  return (
    <div ref={ref} className="ratings" role="group" aria-label={t("review.how_well")}>
      {EASES.map((e, i) => (
        <button key={e} type="button" data-ease={e} className={`btn rating rating-${e}`} aria-keyshortcuts={String(i + 1)} onClick={() => onRate(e)}>
          <span className="rating-label">{t(`review.ease.${e}`)}</span>
          <span className="rating-when">{formatInterval(next[e], uiLang)}</span>
        </button>
      ))}
    </div>
  );
};

