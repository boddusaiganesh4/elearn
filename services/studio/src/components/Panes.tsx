"use client";

import { useCallback, useEffect, useRef, useState } from "react";

/**
 * Resizable, collapsible columns for the chapter workspace on expanded windows and up (plan 3b.3, 3b.4).
 * Same behaviour as the learner app: keyboard splitter (WAI-ARIA window splitter), collapse buttons as the non-drag
 * alternative (WCAG 2.5.7), sizes remembered on this device.
 */
export interface PaneLayout {
  sizes: number[];
  collapsed: boolean[];
}

const KEY = "studio.layout.v1";
export const DEFAULT_LAYOUT: PaneLayout = { sizes: [22, 52, 26], collapsed: [false, false, false] };
const MIN = [14, 34, 16];

export function usePaneLayout() {
  const [layout, setLayout] = useState<PaneLayout>(DEFAULT_LAYOUT);
  const loaded = useRef(false);
  useEffect(() => {
    try {
      const raw = JSON.parse(localStorage.getItem(KEY) ?? "null") as PaneLayout | null;
      // eslint-disable-next-line react-hooks/set-state-in-effect -- restore the saved layout after hydration
      if (raw?.sizes?.length === 3 && raw.collapsed?.length === 3) setLayout({ sizes: raw.sizes, collapsed: [!!raw.collapsed[0], false, !!raw.collapsed[2]] });
    } catch {
      /* ignore */
    }
    loaded.current = true;
  }, []);
  useEffect(() => {
    if (!loaded.current) return;
    try {
      localStorage.setItem(KEY, JSON.stringify(layout));
    } catch {
      /* not remembered */
    }
  }, [layout]);
  const resize = useCallback((l: number, r: number, delta: number) => {
    setLayout((x) => {
      const sizes = [...x.sizes];
      const d = Math.max(MIN[l] - sizes[l], Math.min(sizes[r] - MIN[r], delta));
      sizes[l] += d;
      sizes[r] -= d;
      return { ...x, sizes };
    });
  }, []);
  const setShare = useCallback((l: number, r: number, share: number) => {
    setLayout((x) => {
      const sizes = [...x.sizes];
      const total = sizes[l] + sizes[r];
      const want = Math.max(MIN[l], Math.min(total - MIN[r], total * share));
      sizes[l] = want;
      sizes[r] = total - want;
      return { ...x, sizes };
    });
  }, []);
  const toggle = useCallback((i: number) => setLayout((x) => ({ ...x, collapsed: x.collapsed.map((c, j) => (j === i ? !c : c)) })), []);
  return { layout, resize, setShare, toggle };
}

export function gridColumns(layout: PaneLayout): string {
  const col = (i: number) => (layout.collapsed[i] ? "52px" : `minmax(0, ${layout.sizes[i].toFixed(2)}fr)`);
  // With the sources folded to their pill, the editor takes the room they leave; the outputs keep their width.
  const centre = layout.collapsed[0] ? `minmax(0, ${(layout.sizes[0] + layout.sizes[1]).toFixed(2)}fr)` : col(1);
  return `${col(0)} 12px ${centre} 12px ${col(2)}`;
}

function neighbours(layout: PaneLayout, gap: number): [number, number] | null {
  let l = gap;
  while (l >= 0 && layout.collapsed[l]) l--;
  let r = gap + 1;
  while (r < 3 && layout.collapsed[r]) r++;
  return l >= 0 && r < 3 ? [l, r] : null;
}

export function Splitter({ label, layout, gap, container, onResize, onShare }: {
  label: string;
  layout: PaneLayout;
  gap: number;
  container: React.RefObject<HTMLElement | null>;
  onResize: (l: number, r: number, delta: number) => void;
  onShare: (l: number, r: number, share: number) => void;
}) {
  const drag = useRef<{ x: number; units: number } | null>(null);
  const pair = neighbours(layout, gap);
  if (!pair) return <div className="gutter" aria-hidden="true" />;
  const [l, r] = pair;
  const share = Math.round((layout.sizes[l] / (layout.sizes[l] + layout.sizes[r])) * 100);
  const unitsPerPx = () => {
    const el = container.current;
    const open = layout.sizes.reduce((n, s, i) => n + (i > 0 && layout.collapsed[i] ? 0 : s), 0);
    const fixed = 24 + layout.collapsed.filter(Boolean).length * 52;
    return el ? open / Math.max(1, el.clientWidth - fixed) : 0;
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
        const step = e.shiftKey ? 6 : 2;
        if (e.key === "ArrowLeft") { e.preventDefault(); onResize(l, r, -step); }
        else if (e.key === "ArrowRight") { e.preventDefault(); onResize(l, r, step); }
        else if (e.key === "Home") { e.preventDefault(); onShare(l, r, 0); }
        else if (e.key === "End") { e.preventDefault(); onShare(l, r, 1); }
        else if (e.key === "Enter") { e.preventDefault(); onShare(l, r, DEFAULT_LAYOUT.sizes[l] / (DEFAULT_LAYOUT.sizes[l] + DEFAULT_LAYOUT.sizes[r])); }
      }}
      onDoubleClick={() => onShare(l, r, DEFAULT_LAYOUT.sizes[l] / (DEFAULT_LAYOUT.sizes[l] + DEFAULT_LAYOUT.sizes[r]))}
      onPointerDown={(e) => {
        (e.target as HTMLElement).setPointerCapture(e.pointerId);
        drag.current = { x: e.clientX, units: unitsPerPx() };
      }}
      onPointerMove={(e) => {
        const d = drag.current;
        if (!d) return;
        onResize(l, r, (e.clientX - d.x) * d.units);
        d.x = e.clientX;
      }}
      onPointerUp={() => { drag.current = null; }}
      onPointerCancel={() => { drag.current = null; }}
    >
      <span className="splitter-grip" aria-hidden="true" />
    </div>
  );
}
