import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { t } from "../../i18n";
import type { MindNode } from "../../lib/types";
import { Icon } from "../Icon";
import {
  ancestors, bounds, branchIndex, clampZoom, easeOut, edgePath, fitView, layout, lerp, panIntoView, zoomAt,
  type Box, type Pos, type Size, type Tree, type View,
} from "./mapLayout";

export interface SnapshotNode {
  id: string;
  label: string;
  x: number;
  y: number;
  w: number;
  h: number;
  color: string;
  root: boolean;
}
export interface Snapshot {
  nodes: SnapshotNode[];
  edges: { d: string; color: string }[];
  box: Box;
  colors: { bg: string; surface: string; text: string; border: string };
}

/** Below this zoom the 14px topic names would be smaller than 13px (UI §5). */
const READABLE = 13 / 14;
/** How close to the canvas edge a map that does not fit may start: a phone needs every pixel of width. */
const EDGE = 8;
/** A whole-map fit can make the names too small to read: then zoom in to a readable size, from the map's left edge. */
function readable(v: View, box: Box, vh: number): View {
  if (v.k >= READABLE) return v;
  return { ...zoomAt(v, READABLE, 0, vh / 2), x: EDGE - box.x * READABLE };
}

export interface CanvasApi {
  fit: () => void;
  /** Like fit, but never so small that the names cannot be read: the main topic stays in view and the rest is a drag away. */
  home: () => void;
  zoomBy: (factor: number) => void;
  /** The student has zoomed or dragged since this moment (performance.now()): a fit that was waiting must not undo it. */
  movedSince: (time: number) => boolean;
  /** The node whose screen position should stay put during the next relayout (null: none). */
  anchor: (id: string | null) => void;
  snapshot: () => Snapshot | undefined;
}

interface Props {
  apiRef: React.MutableRefObject<CanvasApi | null>;
  tree: Tree<MindNode>;
  order: MindNode[];
  expanded: Set<string>;
  selected: string | null;
  focusId: string | null;
  setFocusId: (id: string) => void;
  onSelect: (id: string) => void;
  onToggle: (id: string, open?: boolean) => void;
  hidden: (n: MindNode) => boolean;
  label: (n: MindNode) => string;
  lang: string;
  onSeeAll: () => void;
}

interface Plan {
  ids: string[];
  from: Map<string, Pos>;
  to: Map<string, Pos>;
  opFrom: Map<string, number>;
  opTo: Map<string, number>;
  v0: View;
  v1: View;
  instant: boolean;
  exiting: string[];
}

const DEFAULT_SIZE: Size = { w: 160, h: 44 };

/** Reads the motion token, so reduced motion and calm mode make every change instant. */
function duration(el: Element | null): number {
  if (!el) return 0;
  const raw = getComputedStyle(el).getPropertyValue("--dur-3").trim();
  const ms = raw.endsWith("ms") ? parseFloat(raw) : raw.endsWith("s") ? parseFloat(raw) * 1000 : 240;
  return Number.isFinite(ms) ? ms : 240;
}

const colorFor = (tree: Tree, id: string): string => {
  const i = branchIndex(tree, id);
  return i < 0 ? "var(--primary)" : `var(--accent-${(i % 6) + 1})`;
};

export function MindCanvas({ apiRef, tree, order, expanded, selected, focusId, setFocusId, onSelect, onToggle, hidden, label, lang, onSeeAll }: Props) {
  const viewport = useRef<HTMLDivElement>(null);
  const world = useRef<HTMLDivElement>(null);
  const measureLayer = useRef<HTMLDivElement>(null);
  const nodeEls = useRef(new Map<string, HTMLDivElement>());
  const edgeEls = useRef(new Map<string, SVGPathElement>());
  const shown = useRef(new Map<string, Pos>());
  const opacity = useRef(new Map<string, number>());
  const view = useRef<View>({ x: 0, y: 0, k: 1 });
  const plan = useRef<Plan | null>(null);
  const anim = useRef<number | null>(null);
  const viewAnim = useRef<number | null>(null);
  /** When the student last zoomed or dragged the map. */
  const movedAt = useRef(-1);
  const anchorId = useRef<string | null>(null);
  const first = useRef(true);
  const suppressClick = useRef(false);
  const keyMoved = useRef(false);
  const [sizes, setSizes] = useState<Map<string, Size> | null>(null);
  const [rendered, setRendered] = useState<string[]>([]);
  const [zoomPct, setZoomPct] = useState(100);
  const [fontsTick, setFontsTick] = useState(0);
  const visibleIds = useMemo(() => order.map((n) => n.id), [order]);
  const size = useCallback((id: string) => sizes?.get(id) ?? DEFAULT_SIZE, [sizes]);

  // ---- measuring: every node is rendered once, invisibly, so the layout uses real sizes (labels wrap, never get cut).
  useLayoutEffect(() => {
    const el = measureLayer.current;
    if (!el) return;
    const m = new Map<string, Size>();
    el.querySelectorAll<HTMLElement>("[data-measure]").forEach((n) => {
      m.set(n.dataset.measure as string, { w: Math.ceil(n.offsetWidth), h: Math.ceil(n.offsetHeight) });
    });
    setSizes(m);
  }, [tree, hidden, lang, fontsTick]);
  useEffect(() => {
    let live = true;
    void document.fonts?.ready.then(() => live && setFontsTick((n) => n + 1));
    return () => {
      live = false;
    };
  }, []);

  const target = useMemo(() => (sizes ? layout(tree, expanded, sizes) : null), [tree, expanded, sizes]);

  const applyView = useCallback((v: View) => {
    view.current = v;
    if (world.current) world.current.style.transform = `translate(${v.x}px, ${v.y}px) scale(${v.k})`;
    const pct = Math.round(v.k * 100);
    setZoomPct((p) => (p === pct ? p : pct));
  }, []);

  const animateView = useCallback(
    (to: View, ms = 200) => {
      if (viewAnim.current) cancelAnimationFrame(viewAnim.current);
      const from = view.current;
      const d = Math.min(ms, duration(viewport.current));
      if (!d) return applyView(to);
      const start = performance.now();
      const step = (now: number) => {
        const p = Math.min(1, (now - start) / d);
        const e = easeOut(p);
        applyView({ x: lerp(from.x, to.x, e), y: lerp(from.y, to.y, e), k: lerp(from.k, to.k, e) });
        viewAnim.current = p < 1 ? requestAnimationFrame(step) : null;
      };
      viewAnim.current = requestAnimationFrame(step);
    },
    [applyView],
  );

  const viewportSize = () => ({ vw: viewport.current?.clientWidth ?? 0, vh: viewport.current?.clientHeight ?? 0 });

  // ---- planning: what moves where when the visible set changes.
  useLayoutEffect(() => {
    if (!target || !sizes) return;
    const vis = new Set(visibleIds);
    const prev = shown.current;
    const exiting = [...prev.keys()].filter((id) => !vis.has(id) && tree.byId.has(id));
    for (const id of [...prev.keys()]) if (!tree.byId.has(id)) prev.delete(id); // filtered away: no animation
    const ids = [...visibleIds, ...exiting];
    const from = new Map<string, Pos>(), to = new Map<string, Pos>(), opFrom = new Map<string, number>(), opTo = new Map<string, number>();
    for (const id of visibleIds) {
      const goal = target.get(id) as Pos;
      to.set(id, goal);
      opTo.set(id, 1);
      if (prev.has(id)) {
        from.set(id, prev.get(id) as Pos);
        opFrom.set(id, opacity.current.get(id) ?? 1);
      } else {
        // Children grow out of where their parent was.
        const anc = ancestors(tree, id).find((a) => prev.has(a));
        from.set(id, anc ? (prev.get(anc) as Pos) : goal);
        opFrom.set(id, first.current ? 1 : 0);
      }
    }
    for (const id of exiting) {
      from.set(id, prev.get(id) as Pos);
      opFrom.set(id, opacity.current.get(id) ?? 1);
      const anc = ancestors(tree, id).find((a) => vis.has(a));
      to.set(id, anc ? (target.get(anc) as Pos) : (prev.get(id) as Pos));
      opTo.set(id, 0);
    }

    const { vw, vh } = viewportSize();
    const v0 = view.current;
    let v1 = v0;
    if (first.current) {
      v1 = fitView(bounds(target, sizes, visibleIds), vw, vh);
      v1 = readable(v1, bounds(target, sizes, visibleIds), vh);
      const focus = selected && target.has(selected) ? selected : tree.roots[0]?.id;
      if (focus) v1 = panIntoView(v1, bounds(target, sizes, [focus]), vw, vh, EDGE);
    } else if (anchorId.current && prev.has(anchorId.current) && target.has(anchorId.current)) {
      // Keep the tapped node where the reader's eye is, then reveal its new children if they landed off screen.
      const a = anchorId.current;
      const pa = prev.get(a) as Pos, ta = target.get(a) as Pos;
      v1 = { ...v0, x: v0.x - (ta.x - pa.x) * v0.k, y: v0.y - (ta.y - pa.y) * v0.k };
      if (expanded.has(a)) {
        const kids = (tree.children.get(a) ?? []).map((c) => c.id);
        v1 = panIntoView(v1, bounds(target, sizes, [a, ...kids]), vw, vh);
        v1 = panIntoView(v1, bounds(target, sizes, [a]), vw, vh);
      }
    }
    anchorId.current = null;
    plan.current = { ids, from, to, opFrom, opTo, v0, v1, instant: first.current, exiting };
    first.current = false;
    setRendered(ids);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [target]);

  const finish = useCallback((p: Plan) => {
    for (const id of p.exiting) {
      shown.current.delete(id);
      opacity.current.delete(id);
    }
    if (p.exiting.length) setRendered(p.ids.filter((id) => !p.exiting.includes(id)));
  }, []);

  const apply = useCallback(
    (p: Plan, e: number, moveView = true) => {
      for (const id of p.ids) {
        const a = p.from.get(id) as Pos, b = p.to.get(id) as Pos;
        const pos = { x: lerp(a.x, b.x, e), y: lerp(a.y, b.y, e) };
        const o = lerp(p.opFrom.get(id) ?? 1, p.opTo.get(id) ?? 1, e);
        shown.current.set(id, pos);
        opacity.current.set(id, o);
        const el = nodeEls.current.get(id);
        if (el) {
          el.style.transform = `translate(${pos.x}px, ${pos.y}px)`;
          el.style.opacity = String(o);
        }
      }
      for (const id of p.ids) {
        const parent = tree.byId.get(id)?.parentId;
        const path = edgeEls.current.get(id);
        if (!path || !parent || !shown.current.has(parent)) continue;
        path.setAttribute("d", edgePath(shown.current.get(parent) as Pos, size(parent), shown.current.get(id) as Pos, size(id)));
        path.style.opacity = String(opacity.current.get(id) ?? 1);
      }
      if (moveView) applyView({ x: lerp(p.v0.x, p.v1.x, e), y: lerp(p.v0.y, p.v1.y, e), k: lerp(p.v0.k, p.v1.k, e) });
    },
    [tree, size, applyView],
  );

  // ---- running the plan once the new elements exist (before paint, so nothing flashes at 0,0).
  useLayoutEffect(() => {
    const p = plan.current;
    if (!p) return;
    plan.current = null;
    if (anim.current) cancelAnimationFrame(anim.current);
    if (viewAnim.current) cancelAnimationFrame(viewAnim.current);
    const d = p.instant ? 0 : duration(viewport.current);
    apply(p, d ? 0 : 1);
    if (!d) return finish(p);
    const start = performance.now();
    const step = (now: number) => {
      const k = Math.min(1, (now - start) / d);
      apply(p, easeOut(k), movedAt.current < start);
      if (k < 1) anim.current = requestAnimationFrame(step);
      else {
        anim.current = null;
        finish(p);
      }
    };
    anim.current = requestAnimationFrame(step);
  }, [rendered, apply, finish]);

  useEffect(() => () => {
    if (anim.current) cancelAnimationFrame(anim.current);
    if (viewAnim.current) cancelAnimationFrame(viewAnim.current);
  }, []);

  // ---- imperative API for the toolbar.
  useEffect(() => {
    apiRef.current = {
      fit: () => {
        if (!target || !sizes) return;
        const { vw, vh } = viewportSize();
        animateView(fitView(bounds(target, sizes, visibleIds), vw, vh), 240);
      },
      home: () => {
        if (!target || !sizes) return;
        const { vw, vh } = viewportSize();
        const box = bounds(target, sizes, visibleIds);
        let next = readable(fitView(box, vw, vh), box, vh);
        const root = tree.roots[0]?.id;
        if (root) next = panIntoView(next, bounds(target, sizes, [root]), vw, vh, EDGE);
        animateView(next, 240);
      },
      movedSince: (time: number) => movedAt.current >= time,
      zoomBy: (f: number) => {
        movedAt.current = performance.now();
        const { vw, vh } = viewportSize();
        animateView(zoomAt(view.current, view.current.k * f, vw / 2, vh / 2), 160);
      },
      anchor: (id: string | null) => {
        anchorId.current = id;
      },
      snapshot: () => {
        if (!target || !sizes || !viewport.current) return undefined;
        const css = getComputedStyle(viewport.current);
        const resolve = (v: string) => {
          const m = /^var\((--[\w-]+)\)$/.exec(v);
          return m ? css.getPropertyValue(m[1]).trim() || "#1f4fd8" : v;
        };
        const nodes = order.map((n) => {
          const p = target.get(n.id) as Pos;
          const s = size(n.id);
          return { id: n.id, label: hidden(n) ? "…" : label(n), x: p.x, y: p.y, w: s.w, h: s.h, color: resolve(n.parentId ? colorFor(tree, n.id) : "var(--day)"), root: !n.parentId };
        });
        const edges = order
          .filter((n) => n.parentId && target.has(n.parentId))
          .map((n) => ({ d: edgePath(target.get(n.parentId as string) as Pos, size(n.parentId as string), target.get(n.id) as Pos, size(n.id)), color: resolve(colorFor(tree, n.id)) }));
        return {
          nodes, edges, box: bounds(target, sizes, visibleIds),
          colors: { bg: css.getPropertyValue("--bg").trim(), surface: css.getPropertyValue("--surface").trim(), text: css.getPropertyValue("--text").trim(), border: css.getPropertyValue("--border").trim() },
        };
      },
    };
  });

  // ---- when the canvas changes size (details sheet opens, window resizes), keep the selected node in view.
  useEffect(() => {
    const el = viewport.current;
    if (!el || typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(() => {
      if (!selected || !target || !sizes || !target.has(selected)) return;
      const { vw, vh } = viewportSize();
      const next = panIntoView(view.current, bounds(target, sizes, [selected]), vw, vh - 60, 32); // 60: the zoom buttons
      if (next !== view.current) animateView(next, 160);
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, [selected, target, sizes, animateView]);

  // ---- keyboard focus follows the roving tabindex and is always brought into view (WCAG 2.4.11).
  useEffect(() => {
    if (!keyMoved.current || !focusId) return;
    keyMoved.current = false;
    const el = nodeEls.current.get(focusId);
    el?.focus({ preventScroll: true });
    if (target && sizes && target.has(focusId)) {
      const { vw, vh } = viewportSize();
      const next = panIntoView(view.current, bounds(target, sizes, [focusId]), vw, vh, 48);
      if (next !== view.current) animateView(next, 160);
    }
  }, [focusId, target, sizes, animateView]);

  // ---- pointer: drag to pan, two fingers to pinch, wheel to pan, Ctrl/⌘+wheel to zoom.
  const pointers = useRef(new Map<number, { x: number; y: number }>());
  const gesture = useRef<{ sx: number; sy: number; moved: boolean; dist?: number; mid?: { x: number; y: number } } | null>(null);
  const local = (x: number, y: number) => {
    const r = viewport.current?.getBoundingClientRect();
    return { x: x - (r?.left ?? 0), y: y - (r?.top ?? 0) };
  };
  const pinchInfo = () => {
    const [a, b] = [...pointers.current.values()];
    return { dist: Math.hypot(a.x - b.x, a.y - b.y), mid: local((a.x + b.x) / 2, (a.y + b.y) / 2) };
  };

  const onPointerDown = (e: React.PointerEvent) => {
    if (e.pointerType === "mouse" && e.button !== 0) return;
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pointers.current.size === 1) gesture.current = { sx: e.clientX, sy: e.clientY, moved: false };
    else if (pointers.current.size === 2 && gesture.current) {
      const p = pinchInfo();
      gesture.current = { ...gesture.current, moved: true, dist: p.dist, mid: p.mid };
      viewport.current?.setPointerCapture(e.pointerId);
    }
  };
  const onPointerMove = (e: React.PointerEvent) => {
    const prev = pointers.current.get(e.pointerId);
    const g = gesture.current;
    if (!prev || !g) return;
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pointers.current.size >= 2 && g.dist && g.mid) {
      const p = pinchInfo();
      movedAt.current = performance.now();
      let v = zoomAt(view.current, view.current.k * (p.dist / g.dist), p.mid.x, p.mid.y);
      v = { ...v, x: v.x + (p.mid.x - g.mid.x), y: v.y + (p.mid.y - g.mid.y) };
      applyView(v);
      g.dist = p.dist;
      g.mid = p.mid;
      return;
    }
    if (!g.moved && Math.hypot(e.clientX - g.sx, e.clientY - g.sy) > 5) {
      g.moved = true;
      viewport.current?.setPointerCapture(e.pointerId);
      viewport.current?.classList.add("panning");
    }
    if (!g.moved) return;
    movedAt.current = performance.now();
    applyView({ ...view.current, x: view.current.x + e.clientX - prev.x, y: view.current.y + e.clientY - prev.y });
  };
  const onPointerEnd = (e: React.PointerEvent) => {
    pointers.current.delete(e.pointerId);
    if (gesture.current?.moved) {
      suppressClick.current = true;
      window.setTimeout(() => {
        suppressClick.current = false;
      }, 0);
    }
    if (pointers.current.size === 0) {
      gesture.current = null;
      viewport.current?.classList.remove("panning");
    } else if (gesture.current) gesture.current.dist = undefined;
  };

  useEffect(() => {
    const el = viewport.current;
    if (!el) return;
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      movedAt.current = performance.now();
      if (e.ctrlKey || e.metaKey) {
        const p = local(e.clientX, e.clientY);
        applyView(zoomAt(view.current, view.current.k * Math.exp(-e.deltaY * 0.0015), p.x, p.y));
      } else {
        const dx = e.shiftKey ? e.deltaY : e.deltaX;
        const dy = e.shiftKey ? 0 : e.deltaY;
        applyView({ ...view.current, x: view.current.x - dx, y: view.current.y - dy });
      }
    };
    el.addEventListener("wheel", onWheel, { passive: false });
    return () => el.removeEventListener("wheel", onWheel);
  }, [applyView]);

  // ---- keyboard on the canvas: arrows pan (canvas focused), + - 0 zoom and fit (anywhere in the map).
  const onCanvasKey = (e: React.KeyboardEvent) => {
    if (e.key === "+" || e.key === "=") { e.preventDefault(); apiRef.current?.zoomBy(1.25); return; }
    if (e.key === "-" || e.key === "_") { e.preventDefault(); apiRef.current?.zoomBy(1 / 1.25); return; }
    if (e.key === "0") { e.preventDefault(); apiRef.current?.fit(); return; }
    if (e.target !== viewport.current) return;
    const step = e.shiftKey ? 160 : 48;
    const pan: Record<string, [number, number]> = { ArrowLeft: [step, 0], ArrowRight: [-step, 0], ArrowUp: [0, step], ArrowDown: [0, -step] };
    const d = pan[e.key];
    if (d) {
      e.preventDefault();
      movedAt.current = performance.now();
      animateView({ ...view.current, x: view.current.x + d[0], y: view.current.y + d[1] }, 120);
    }
  };

  const kidsOf = (id: string) => tree.children.get(id) ?? [];
  const onNodeKey = (e: React.KeyboardEvent, n: MindNode) => {
    const idx = order.findIndex((x) => x.id === n.id);
    const move = (i: number) => {
      const next = order[Math.max(0, Math.min(order.length - 1, i))];
      if (!next) return;
      keyMoved.current = true;
      setFocusId(next.id);
    };
    const kids = kidsOf(n.id).length;
    switch (e.key) {
      case "ArrowDown": e.preventDefault(); e.stopPropagation(); move(idx + 1); break;
      case "ArrowUp": e.preventDefault(); e.stopPropagation(); move(idx - 1); break;
      case "Home": e.preventDefault(); move(0); break;
      case "End": e.preventDefault(); move(order.length - 1); break;
      case "ArrowRight":
        e.preventDefault(); e.stopPropagation();
        if (kids && !expanded.has(n.id)) onToggle(n.id, true);
        else if (kids) move(idx + 1);
        break;
      case "ArrowLeft": {
        e.preventDefault(); e.stopPropagation();
        if (kids && expanded.has(n.id)) onToggle(n.id, false);
        else if (n.parentId) move(order.findIndex((x) => x.id === n.parentId));
        break;
      }
      case "*": {
        e.preventDefault();
        const siblings = n.parentId ? kidsOf(n.parentId) : tree.roots;
        siblings.forEach((s) => kidsOf(s.id).length && onToggle(s.id, true));
        break;
      }
      case "Enter":
      case " ":
        e.preventDefault();
        onSelect(n.id);
        break;
    }
  };

  const nodeName = (n: MindNode) => {
    const kids = kidsOf(n.id).length;
    const text = hidden(n) ? t("mm.hidden") : label(n);
    const base = kids ? t("mm.branch", { label: text, n: kids }) : text;
    return n.examImportant && !hidden(n) ? `${base}, ${t("mm.exam")}` : base;
  };

  const renderNode = (n: MindNode, measuring: boolean) => {
    const kids = kidsOf(n.id).length;
    const open = expanded.has(n.id);
    const siblings = n.parentId ? kidsOf(n.parentId) : tree.roots;
    const common = {
      className: `mmc-node ${n.parentId ? "" : "root"} ${selected === n.id ? "sel" : ""} ${kids ? "parent" : ""}`,
      style: { "--branch": colorFor(tree, n.id) } as React.CSSProperties,
      lang,
    };
    const body = (
      <>
        <span className="mmc-label">{hidden(n) ? "…" : label(n)}</span>
        {n.examImportant && !hidden(n) && <span className="mmc-star" aria-hidden="true"><Icon name="star" size={16} /></span>}
        {kids > 0 && (
          <span
            className="mmc-toggle"
            aria-hidden="true"
            title={open ? t("mm.collapse") : t("mm.expand")}
            onClick={measuring ? undefined : (e) => {
              e.stopPropagation();
              if (suppressClick.current) return;
              setFocusId(n.id);
              onToggle(n.id);
            }}
          >
            {open ? <Icon name="chevron-left" size={16} /> : <span className="mmc-count">{kids}</span>}
          </span>
        )}
      </>
    );
    if (measuring) return <div key={n.id} data-measure={n.id} {...common}>{body}</div>;
    return (
      <div
        key={n.id}
        id={`mmc-${n.id}`}
        ref={(el) => {
          if (el) nodeEls.current.set(n.id, el);
          else nodeEls.current.delete(n.id);
        }}
        role="treeitem"
        aria-level={ancestors(tree, n.id).length + 1}
        aria-posinset={siblings.findIndex((s) => s.id === n.id) + 1}
        aria-setsize={siblings.length}
        aria-expanded={kids ? open : undefined}
        aria-selected={selected === n.id}
        aria-label={nodeName(n)}
        tabIndex={focusId === n.id || (!focusId && n.id === order[0]?.id) ? 0 : -1}
        onFocus={() => setFocusId(n.id)}
        onClick={() => {
          if (suppressClick.current) return;
          setFocusId(n.id);
          onSelect(n.id);
        }}
        onDoubleClick={() => kids && onToggle(n.id)}
        onKeyDown={(e) => onNodeKey(e, n)}
        {...common}
      >
        {body}
      </div>
    );
  };

  const renderedSet = new Set(rendered);
  const renderedNodes = rendered.map((id) => tree.byId.get(id)).filter((n): n is MindNode => !!n);

  return (
    <div
      className="mmc-viewport"
      ref={viewport}
      tabIndex={0}
      aria-label={t("mm.canvas")}
      aria-describedby="mmc-help"
      onKeyDown={onCanvasKey}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerEnd}
      onPointerCancel={onPointerEnd}
      onDoubleClick={(e) => {
        if (e.target === viewport.current || e.target === world.current) apiRef.current?.fit();
      }}
    >
      <p id="mmc-help" className="sr-only">{t("mm.canvas_help")}</p>
      <div className="mmc-measure" ref={measureLayer} aria-hidden="true">
        {[...tree.byId.values()].map((n) => renderNode(n, true))}
      </div>
      <div className="mmc-world" ref={world}>
        <svg className="mmc-edges" width="1" height="1" aria-hidden="true" focusable="false">
          {renderedNodes
            .filter((n) => n.parentId && renderedSet.has(n.parentId))
            .map((n) => (
              <path
                key={n.id}
                ref={(el) => {
                  if (el) edgeEls.current.set(n.id, el);
                  else edgeEls.current.delete(n.id);
                }}
                style={{ stroke: colorFor(tree, n.id) }}
              />
            ))}
        </svg>
        <div role="tree" aria-label={t("mm.visual")} className="mmc-tree">
          {renderedNodes.map((n) => renderNode(n, false))}
        </div>
      </div>
      <div className="mmc-zoom" role="group" aria-label={t("mm.zoom")} onPointerDown={(e) => e.stopPropagation()}>
        <button type="button" className="icon-btn ghost" onClick={() => apiRef.current?.zoomBy(1 / 1.25)} aria-label={t("mm.zoom_out")} disabled={zoomPct <= Math.round(clampZoom(0) * 100)}>
          <Icon name="minus" size={18} />
        </button>
        <button type="button" className="link-btn" onClick={onSeeAll}>
          {t("mm.fit")}
        </button>
        <button type="button" className="icon-btn ghost" onClick={() => apiRef.current?.zoomBy(1.25)} aria-label={t("mm.zoom_in")} disabled={zoomPct >= Math.round(clampZoom(9) * 100)}>
          <Icon name="plus" size={18} />
        </button>
      </div>
    </div>
  );
}
