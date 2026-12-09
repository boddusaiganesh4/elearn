import { useMemo, useState } from "react";
import { t } from "../../i18n";
import type { MindNode } from "../../lib/types";

interface Props {
  nodes: MindNode[];
  expanded: Set<string>;
  selectedId: string | null;
  onToggle: (id: string) => void;
  onSelect: (id: string) => void;
  lang: string;
}

const W = 150;
const H = 40;
const GAP_X = 60;
const GAP_Y = 14;

/** Secondary, visual view of the mind map. The tree and outline views are the accessible forms. */
export default function MindMapVisual({ nodes, expanded, selectedId, onToggle, onSelect, lang }: Props) {
  const [zoom, setZoom] = useState(1);
  const layout = useMemo(() => {
    const kids = new Map<string | null, MindNode[]>();
    for (const n of nodes) kids.set(n.parentId, [...(kids.get(n.parentId) ?? []), n]);
    const pos = new Map<string, { x: number; y: number; node: MindNode }>();
    const edges: [string, string][] = [];
    let row = 0;
    const place = (n: MindNode): number => {
      const visible = expanded.has(n.id) ? (kids.get(n.id) ?? []) : [];
      let y: number;
      if (!visible.length) y = row++ * (H + GAP_Y);
      else {
        const ys = visible.map((c) => {
          edges.push([n.id, c.id]);
          return place(c);
        });
        y = (ys[0] + ys[ys.length - 1]) / 2;
      }
      pos.set(n.id, { x: n.depth * (W + GAP_X), y, node: n });
      return y;
    };
    for (const r of kids.get(null) ?? []) place(r);
    return { pos, edges, rows: row };
  }, [nodes, expanded]);

  const width = 3 * W + 2 * GAP_X + 20;
  const height = Math.max(1, layout.rows) * (H + GAP_Y) + 20;
  const hasKids = (id: string) => nodes.some((n) => n.parentId === id);

  return (
    <div className="mm-visual">
      <div className="row">
        <button type="button" className="btn ghost" onClick={() => setZoom((z) => Math.min(2, z + 0.25))}>
          {t("mm.zoom_in")}
        </button>
        <button type="button" className="btn ghost" onClick={() => setZoom((z) => Math.max(0.5, z - 0.25))}>
          {t("mm.zoom_out")}
        </button>
      </div>
      <p className="muted small">{t("mm.visual_note")}</p>
      <div className="mm-scroll">
        <svg width={width * zoom} height={height * zoom} viewBox={`-10 -10 ${width} ${height}`} role="group" aria-label={t("mm.visual")}>
          {layout.edges.map(([a, b]) => {
            const pa = layout.pos.get(a);
            const pb = layout.pos.get(b);
            return pa && pb ? <path key={`${a}-${b}`} d={`M${pa.x + W} ${pa.y + H / 2} C ${pa.x + W + 30} ${pa.y + H / 2}, ${pb.x - 30} ${pb.y + H / 2}, ${pb.x} ${pb.y + H / 2}`} className="mm-edge" /> : null;
          })}
          {[...layout.pos.values()].map(({ x, y, node }) => (
            <g
              key={node.id}
              role="button"
              tabIndex={0}
              aria-label={hasKids(node.id) ? `${node.label}, ${expanded.has(node.id) ? t("mm.collapse") : t("mm.expand")}` : node.label}
              className={`mm-node ${selectedId === node.id ? "sel" : ""}`}
              onClick={() => {
                onSelect(node.id);
                if (hasKids(node.id)) onToggle(node.id);
              }}
              onKeyDown={(e) => {
                if (e.key === "Enter" || e.key === " ") {
                  e.preventDefault();
                  onSelect(node.id);
                  if (hasKids(node.id)) onToggle(node.id);
                }
              }}
            >
              <rect x={x} y={y} width={W} height={H} rx={12} />
              <text x={x + W / 2} y={y + H / 2 + 5} textAnchor="middle" lang={lang}>
                {node.label.length > 18 ? `${node.label.slice(0, 17)}…` : node.label}
              </text>
            </g>
          ))}
        </svg>
      </div>
    </div>
  );
}
