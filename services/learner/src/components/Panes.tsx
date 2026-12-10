import { useCallback, useEffect, useRef, useState } from "react";

/**
 * Resizable, collapsible panes for the chapter workspace on expanded windows and up (plan 3b.2, 3b.4).
 * Sizes are relative units (sum about 100), saved per device. Collapsing is the non-drag alternative (WCAG 2.5.7);
 * the splitter is also keyboard operable (WAI-ARIA window splitter: arrows, Home, End, Enter resets).
 */
export interface PaneLayout {
  sizes: number[];
  collapsed: boolean[];
}

const KEY = "alp.layout.v1";
export const DEFAULT_LAYOUT: PaneLayout = { sizes: [44, 28, 28], collapsed: [false, false, false] };
const MIN = [30, 18, 18];

function load(): PaneLayout {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) ?? "null") as PaneLayout | null;
    if (raw && raw.sizes?.length === 3 && raw.collapsed?.length === 3 && raw.sizes.every((n) => typeof n === "number" && n > 0)) {
      return { sizes: raw.sizes, collapsed: [false, !!raw.collapsed[1], !!raw.collapsed[2]] };
    }
  } catch {
    /* ignore a corrupt value */
  }
  return DEFAULT_LAYOUT;
}

export function usePaneLayout() {
  const [layout, setLayout] = useState<PaneLayout>(load);
  useEffect(() => {
    try {
      localStorage.setItem(KEY, JSON.stringify(layout));
    } catch {
      /* storage full or blocked: layout simply is not remembered */
    }
  }, [layout]);

  /** Move `delta` units from the right neighbour to the left neighbour, within the minimums. */
  const resize = useCallback((left: number, right: number, delta: number) => {
    setLayout((l) => {
      const sizes = [...l.sizes];
      const d = Math.max(MIN[left] - sizes[left], Math.min(sizes[right] - MIN[right], delta));
      sizes[left] += d;
      sizes[right] -= d;
      return { ...l, sizes };
    });
  }, []);
  const setPair = useCallback((left: number, right: number, leftShare: number) => {
    setLayout((l) => {
      const sizes = [...l.sizes];
      const total = sizes[left] + sizes[right];
      const want = Math.max(MIN[left], Math.min(total - MIN[right], total * leftShare));
      sizes[left] = want;
      sizes[right] = total - want;
      return { ...l, sizes };
    });
  }, []);
  const toggle = useCallback((i: number) => setLayout((l) => ({ ...l, collapsed: l.collapsed.map((c, j) => (j === i ? !c : c)) })), []);
  const reset = useCallback(() => setLayout(DEFAULT_LAYOUT), []);
  return { layout, resize, setPair, toggle, reset };
}

export function gridColumns(layout: PaneLayout): string {
  const col = (i: number) => (layout.collapsed[i] ? "56px" : `minmax(0, ${layout.sizes[i].toFixed(2)}fr)`);
  return `${col(0)} 12px ${col(1)} 12px ${col(2)}`;
}

/** The open panes either side of gap `gap` (0: between pane 0 and 1, 1: between 1 and 2). */
export function neighbours(layout: PaneLayout, gap: number): [number, number] | null {
  let left = gap;
  while (left >= 0 && layout.collapsed[left]) left--;
  let right = gap + 1;
  while (right < 3 && layout.collapsed[right]) right++;
  return left >= 0 && right < 3 ? [left, right] : null;
}

interface SplitterProps {
  label: string;
  layout: PaneLayout;
  gap: number;
  container: React.RefObject<HTMLElement | null>;
  onResize: (left: number, right: number, delta: number) => void;
  onSetPair: (left: number, right: number, share: number) => void;
}

export function Splitter({ label, layout, gap, container, onResize, onSetPair }: SplitterProps) {
  const pair = neighbours(layout, gap);
  const drag = useRef<{ x: number; px: number; units: number } | null>(null);
  if (!pair) return <div className="gutter" aria-hidden="true" />;
  const [l, r] = pair;
  const share = Math.round((layout.sizes[l] / (layout.sizes[l] + layout.sizes[r])) * 100);

  const unitsPerPx = () => {
    const el = container.current;
    if (!el) return 0;
    const openUnits = layout.sizes.reduce((sum, s, i) => sum + (layout.collapsed[i] ? 0 : s), 0);
    const fixed = 24 + layout.collapsed.filter(Boolean).length * 56;
    return openUnits / Math.max(1, el.clientWidth - fixed);
  };

  return (
    <div
      className="gutter splitter"
      role="separator"
      aria-orientation="vertical"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={share}
      tabIndex={0}
      onKeyDown={(e) => {
        const step = e.shiftKey ? 8 : 3;
        if (e.key === "ArrowLeft") { e.preventDefault(); onResize(l, r, -step); }
        else if (e.key === "ArrowRight") { e.preventDefault(); onResize(l, r, step); }
        else if (e.key === "Home") { e.preventDefault(); onSetPair(l, r, 0); }
        else if (e.key === "End") { e.preventDefault(); onSetPair(l, r, 1); }
        else if (e.key === "Enter") { e.preventDefault(); onSetPair(l, r, 0.6); }
      }}
      onDoubleClick={() => onSetPair(l, r, 0.6)}
      onPointerDown={(e) => {
        (e.target as HTMLElement).setPointerCapture(e.pointerId);
        drag.current = { x: e.clientX, px: 0, units: unitsPerPx() };
      }}
      onPointerMove={(e) => {
        const d = drag.current;
        if (!d) return;
        const dx = e.clientX - d.x;
        d.x = e.clientX;
        onResize(l, r, dx * d.units);
      }}
      onPointerUp={() => { drag.current = null; }}
      onPointerCancel={() => { drag.current = null; }}
    >
      <span className="splitter-grip" aria-hidden="true" />
    </div>
  );
}
