/**
 * Mind-map layout (plan 4.5), shared by the learner map and the studio editor (plan 5.4) so teachers see what learners see.
 * A left-to-right tidy tree. Pure functions, no DOM, so they are unit tested.
 *
 * - Columns are per depth and sized from *all* nodes at that depth, so expanding or folding never moves a column sideways
 *   (protects the reader's mental map).
 * - Leaves stack top to bottom; a parent is centred on its visible children.
 * - Folded parents keep their place; only what is below them moves.
 */
/** The fields the layout needs. Both apps pass their own mind-map node type. */
export interface TreeNode {
  id: string;
  parentId: string | null;
}

export interface Size {
  w: number;
  h: number;
}
export interface Pos {
  x: number;
  y: number;
}

export interface Tree<N extends TreeNode = TreeNode> {
  byId: Map<string, N>;
  children: Map<string, N[]>;
  roots: N[];
}

export function buildTree<N extends TreeNode>(nodes: N[], keep?: Set<string>): Tree<N> {
  const byId = new Map<string, N>();
  const children = new Map<string, N[]>();
  const roots: N[] = [];
  for (const n of nodes) {
    if (keep && !keep.has(n.id)) continue;
    byId.set(n.id, n);
  }
  for (const n of byId.values()) {
    if (n.parentId && byId.has(n.parentId)) children.set(n.parentId, [...(children.get(n.parentId) ?? []), n]);
    else roots.push(n);
  }
  return { byId, children, roots };
}

/** Visible nodes in depth-first (reading and keyboard) order. */
export function visibleOrder<N extends TreeNode>(tree: Tree<N>, expanded: Set<string>): N[] {
  const out: N[] = [];
  const walk = (n: N) => {
    out.push(n);
    if (expanded.has(n.id)) for (const c of tree.children.get(n.id) ?? []) walk(c);
  };
  tree.roots.forEach(walk);
  return out;
}

export function ancestors(tree: Tree, id: string): string[] {
  const out: string[] = [];
  for (let n = tree.byId.get(id); n?.parentId && tree.byId.has(n.parentId); n = tree.byId.get(n.parentId)) out.push(n.parentId);
  return out;
}

/** Index (0-based) of the top-level branch a node belongs to, for its accent colour. -1 for a root. */
export function branchIndex(tree: Tree, id: string): number {
  const chain = [id, ...ancestors(tree, id)];
  if (chain.length < 2) return -1;
  const top = tree.byId.get(chain[chain.length - 2]);
  const root = chain[chain.length - 1];
  return (tree.children.get(root) ?? []).findIndex((c) => c.id === top?.id);
}

export function depthOf(tree: Tree, id: string): number {
  return ancestors(tree, id).length;
}

/** All ids whose depth is below `level` (1 = roots only, 2 = roots and their children open, ...). */
export function expandToLevel(tree: Tree, level: number): Set<string> {
  const out = new Set<string>();
  const walk = (n: TreeNode, d: number) => {
    if (d >= level - 1) return;
    if (tree.children.get(n.id)?.length) out.add(n.id);
    for (const c of tree.children.get(n.id) ?? []) walk(c, d + 1);
  };
  tree.roots.forEach((r) => walk(r, 0));
  return out;
}

export function allParents(tree: Tree): Set<string> {
  return new Set([...tree.children.keys()].filter((id) => tree.children.get(id)?.length));
}

export interface LayoutOptions {
  gapX: number;
  gapY: number;
}

export function layout(tree: Tree, expanded: Set<string>, sizes: Map<string, Size>, opts: LayoutOptions = { gapX: 56, gapY: 14 }): Map<string, Pos> {
  const size = (id: string): Size => sizes.get(id) ?? { w: 160, h: 44 };
  // Column widths from every node at each depth (visible or not), so columns are stable.
  const colW: number[] = [];
  for (const n of tree.byId.values()) {
    const d = depthOf(tree, n.id);
    colW[d] = Math.max(colW[d] ?? 0, size(n.id).w);
  }
  const colX: number[] = [];
  let x = 0;
  for (let d = 0; d < colW.length; d++) {
    colX[d] = x;
    x += (colW[d] ?? 0) + opts.gapX;
  }

  const pos = new Map<string, Pos>();
  let cursor = 0;
  const place = (n: TreeNode, d: number): number => {
    const s = size(n.id);
    const kids = expanded.has(n.id) ? (tree.children.get(n.id) ?? []) : [];
    let centre: number;
    if (!kids.length) {
      centre = cursor + s.h / 2;
      cursor += s.h + opts.gapY;
    } else {
      const centres = kids.map((k) => place(k, d + 1));
      centre = (centres[0] + centres[centres.length - 1]) / 2;
      // A parent taller than its children's span must not overlap what comes after it.
      cursor = Math.max(cursor, centre + s.h / 2 + opts.gapY);
    }
    pos.set(n.id, { x: colX[d] ?? 0, y: centre - s.h / 2 });
    return centre;
  };
  for (const r of tree.roots) {
    place(r, 0);
    cursor += opts.gapY * 2;
  }
  return pos;
}

export interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
}

export function bounds(pos: Map<string, Pos>, sizes: Map<string, Size>, ids?: Iterable<string>): Box {
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  for (const id of ids ?? pos.keys()) {
    const p = pos.get(id);
    if (!p) continue;
    const s = sizes.get(id) ?? { w: 160, h: 44 };
    minX = Math.min(minX, p.x);
    minY = Math.min(minY, p.y);
    maxX = Math.max(maxX, p.x + s.w);
    maxY = Math.max(maxY, p.y + s.h);
  }
  if (minX === Infinity) return { x: 0, y: 0, w: 0, h: 0 };
  return { x: minX, y: minY, w: maxX - minX, h: maxY - minY };
}

export interface View {
  x: number;
  y: number;
  k: number;
}

export const MIN_ZOOM = 0.25;
export const MAX_ZOOM = 2;
export const clampZoom = (k: number) => Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, k));

/** The view that fits `box` into a viewport with a margin, never zooming in past 1.1. */
export function fitView(box: Box, vw: number, vh: number, margin = 32): View {
  if (!box.w || !box.h || !vw || !vh) return { x: margin, y: margin, k: 1 };
  const k = clampZoom(Math.min((vw - margin * 2) / box.w, (vh - margin * 2) / box.h, 1.1));
  return { k, x: (vw - box.w * k) / 2 - box.x * k, y: (vh - box.h * k) / 2 - box.y * k };
}

/** Zoom around a screen point so that point stays put. */
export function zoomAt(v: View, k: number, sx: number, sy: number): View {
  const nk = clampZoom(k);
  const wx = (sx - v.x) / v.k;
  const wy = (sy - v.y) / v.k;
  return { k: nk, x: sx - wx * nk, y: sy - wy * nk };
}

/** Smallest pan that brings `box` (world units) inside the viewport with a margin; unchanged if already inside. */
export function panIntoView(v: View, box: Box, vw: number, vh: number, margin = 24): View {
  const left = box.x * v.k + v.x;
  const top = box.y * v.k + v.y;
  const right = left + box.w * v.k;
  const bottom = top + box.h * v.k;
  let dx = 0, dy = 0;
  if (right > vw - margin) dx = vw - margin - right;
  if (left + dx < margin) dx = margin - left;
  if (bottom > vh - margin) dy = vh - margin - bottom;
  if (top + dy < margin) dy = margin - top;
  return dx || dy ? { ...v, x: v.x + dx, y: v.y + dy } : v;
}

/** Cubic connector from the right edge of a parent to the left edge of a child. */
export function edgePath(a: Pos, as: Size, b: Pos, bs: Size): string {
  const x1 = a.x + as.w, y1 = a.y + as.h / 2;
  const x2 = b.x, y2 = b.y + bs.h / 2;
  const mx = (x1 + x2) / 2;
  return `M${x1.toFixed(1)} ${y1.toFixed(1)} C${mx.toFixed(1)} ${y1.toFixed(1)} ${mx.toFixed(1)} ${y2.toFixed(1)} ${x2.toFixed(1)} ${y2.toFixed(1)}`;
}

export const easeOut = (t: number) => 1 - Math.pow(1 - t, 3);
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
