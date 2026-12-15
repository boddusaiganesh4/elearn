"use client";

/**
 * Mind-map editor (plan 5.4 / 6.3).
 * - The outline (a WAI-ARIA tree) is the primary view and does everything by keyboard:
 *   arrows move, Enter adds a sibling, Tab adds a child, Shift+arrows reorder and change level, Delete removes, F2 renames.
 * - The map draws the same tidy layout the learner app uses (design/map-layout.ts), so teachers see what learners see.
 *   Dragging a node onto another one re-parents it; every drag has a button or key equivalent (WCAG 2.5.7).
 * - "Regenerate this branch" asks the AI for a new chunk or card and shows before and after; nothing changes until accepted.
 */
import { useMemo, useRef, useState } from "react";
import { t } from "@/i18n";
import { Icon } from "@/components/icons";
import { ParagraphPicker } from "@/components/ParagraphPicker";
import { Segmented, Text, Toolbar } from "@/components/tabs/kit";
import { addChild, addSibling, canReparent, indent, move, outdent, outlineProblems, patchNode, removeNode, reparent, replaceBranch } from "@/lib/web/outline";
import { messageOf, post } from "@/lib/web/api";
import { allParents, bounds, branchIndex, buildTree, edgePath, layout, type Pos, type Size } from "../../../../design/map-layout";
import type { Draft, MindNode } from "@/lib/types";
import { shortId } from "@/lib/web/labels";

type Props = { draft: Draft; update: (fn: (d: Draft) => void) => void; readOnly: boolean; basePath: string };
type Proposal = { branchId: string; before: MindNode[]; after: MindNode[] };

const newId = () => `node-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 5)}`;
const BRANCH_COLOURS = ["var(--map-1, #1a73e8)", "var(--map-2, #188038)", "var(--map-3, #b06000)", "var(--map-4, #9334e6)", "var(--map-5, #c5221f)"];

/** Node boxes sized from their text (no DOM measuring), so the map is stable across renders and fonts. */
function sizeOf(n: MindNode): Size {
  const chars = [...n.label].length;
  return { w: Math.max(96, Math.min(240, chars * 8 + 28)), h: n.depth === 0 ? 48 : 40 };
}

export function MindmapEditor({ draft, update, readOnly, basePath }: Props) {
  const nodes = draft.mindmap.nodes as MindNode[];
  const lang = draft.content.targetLanguage;
  const problems = outlineProblems(nodes);
  const [selectedId, setSelectedId] = useState<string>(nodes[0]?.id ?? "");
  const [view, setView] = useState<"outline" | "map">("outline");
  const [undo, setUndo] = useState<{ nodes: MindNode[]; label: string } | null>(null);
  const [status, setStatus] = useState("");
  const selected = nodes.find((n) => n.id === selectedId) ?? nodes[0];
  const treeRef = useRef<HTMLUListElement>(null);

  const setNodes = (next: MindNode[], announce?: string) => {
    if (next === nodes) { if (announce) setStatus(t("mapNotPossible")); return; }
    update((d) => { d.mindmap.nodes = next; });
    if (announce) setStatus(announce);
  };
  const focusItem = (id: string) => setTimeout(() => document.getElementById(`mm-item-${id}`)?.focus(), 0);
  const select = (id: string, focus = true) => { setSelectedId(id); if (focus) focusItem(id); };
  const rename = (id: string) => { setSelectedId(id); setTimeout(() => (document.getElementById("mm-label") as HTMLInputElement | null)?.select(), 0); };

  function remove(n: MindNode) {
    if (n.depth === 0) return;
    const parent = n.parentId ?? nodes[0].id;
    setUndo({ nodes, label: n.label });
    setNodes(removeNode(nodes, n.id), t("mapDeleted", { label: n.label }));
    select(parent);
  }

  function onTreeKey(e: React.KeyboardEvent) {
    if (!selected) return;
    const order = nodes;
    const i = order.findIndex((n) => n.id === selected.id);
    const k = e.key;
    if (k === "ArrowDown" && !e.shiftKey) { e.preventDefault(); if (i < order.length - 1) select(order[i + 1].id); return; }
    if (k === "ArrowUp" && !e.shiftKey) { e.preventDefault(); if (i > 0) select(order[i - 1].id); return; }
    if (k === "Home") { e.preventDefault(); select(order[0].id); return; }
    if (k === "End") { e.preventDefault(); select(order[order.length - 1].id); return; }
    if (k === "F2") { e.preventDefault(); rename(selected.id); return; }
    if (readOnly) return;
    if (k === "Enter") {
      e.preventDefault();
      const id = newId();
      const next = selected.depth === 0 ? addChild(nodes, selected.id, id, t("mapNewNode"), selected.paragraphIds.slice(0, 1)) : addSibling(nodes, selected.id, id, t("mapNewNode"));
      setNodes(next, t("mapAdded"));
      if (next !== nodes) rename(id);
    } else if (k === "Tab" && !e.shiftKey) {
      if (selected.depth >= 2) return; // let Tab leave the tree
      e.preventDefault();
      const id = newId();
      setNodes(addChild(nodes, selected.id, id, t("mapNewNode"), selected.paragraphIds.slice(0, 1)), t("mapAdded"));
      rename(id);
    } else if (e.shiftKey && k === "ArrowUp") { e.preventDefault(); setNodes(move(nodes, selected.id, -1), t("mapMoved")); focusItem(selected.id); }
    else if (e.shiftKey && k === "ArrowDown") { e.preventDefault(); setNodes(move(nodes, selected.id, 1), t("mapMoved")); focusItem(selected.id); }
    else if (e.shiftKey && k === "ArrowRight") { e.preventDefault(); setNodes(indent(nodes, selected.id), t("mapMoved")); focusItem(selected.id); }
    else if (e.shiftKey && k === "ArrowLeft") { e.preventDefault(); setNodes(outdent(nodes, selected.id), t("mapMoved")); focusItem(selected.id); }
    else if (k === "Delete") { e.preventDefault(); remove(selected); }
  }

  const branches = nodes.filter((n) => n.depth === 1).length;
  const cards = nodes.filter((n) => n.depth === 2).length;
  const tree = buildTree(nodes);
  const dot = (id: string) => { const i = branchIndex(tree, id); return i < 0 ? "var(--primary)" : BRANCH_COLOURS[i % BRANCH_COLOURS.length]; };

  return (
    <div className="tb mm-editor">
      <Toolbar summary={t("mapCounts", { branches, cards })}>
        <Segmented label={t("mapView")} value={view} onChange={setView} options={[["outline", t("mapOutline")], ["map", t("mapCanvas")]]} />
      </Toolbar>
      {!readOnly && <p className="tb-help">{t("mindmapHelp")}</p>}
      <div role="status" aria-live="polite">
        {problems.length > 0 && <ul className="notice">{problems.map((p, i) => <li key={i}>{p}</li>)}</ul>}
        {status && <p className="mm-status">{status} {undo && !readOnly && <button className="small" onClick={() => { setNodes(undo.nodes, t("mapRestored", { label: undo.label })); setUndo(null); }}>{t("undoSentence")}</button>}</p>}
      </div>

      <div className="mm-grid">
        {view === "outline" ? (
          <section aria-labelledby="mm-ol-h" className="mm-pane">
            <h3 id="mm-ol-h" className="sr-only">{t("mapOutline")}</h3>
            <ul role="tree" aria-label={t("mapOutline")} className="mm-tree" ref={treeRef} onKeyDown={onTreeKey}>
              {nodes.map((n) => (
                <li key={n.id} id={`mm-item-${n.id}`} role="treeitem" aria-level={n.depth + 1} aria-selected={n.id === selected?.id}
                  className={`mm-d${n.depth}`} tabIndex={n.id === selected?.id ? 0 : -1}
                  onClick={() => select(n.id)} onDoubleClick={() => rename(n.id)}>
                  <span aria-hidden="true" className="mm-bullet" style={{ background: dot(n.id) }} />
                  <span className="mm-label" lang={lang}>{n.label || <em className="muted">{t("mapUnnamed")}</em>}</span>
                  {!n.paragraphIds.length && <span className="chip bad">{t("mapNoCitation")}</span>}
                  <span className="mm-cites">{shortId(n.paragraphIds.join(", "))}</span>
                </li>
              ))}
            </ul>
            <details className="mm-keys keys-hint">
              <summary>{t("mapShortcuts")}</summary>
              <p>{t("mapKeys")}</p>
            </details>
          </section>
        ) : (
          <MapCanvas nodes={nodes} lang={lang} selectedId={selected?.id} readOnly={readOnly}
            onSelect={(id) => setSelectedId(id)}
            onDrop={(id, parent) => { setNodes(reparent(nodes, id, parent), t("mapMoved")); setSelectedId(id); }} />
        )}

        {selected && (
          <NodePanel key={selected.id} node={selected} nodes={nodes} draft={draft} readOnly={readOnly} basePath={basePath}
            setNodes={setNodes} remove={remove} select={select} />
        )}
      </div>
    </div>
  );
}

// ---------------------------------------------------------------- details of the selected node

function NodePanel({ node, nodes, draft, readOnly, basePath, setNodes, remove, select }: {
  node: MindNode; nodes: MindNode[]; draft: Draft; readOnly: boolean; basePath: string;
  setNodes: (next: MindNode[], announce?: string) => void; remove: (n: MindNode) => void; select: (id: string) => void;
}) {
  const lang = draft.content.targetLanguage;
  const [instruction, setInstruction] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [proposal, setProposal] = useState<Proposal | null>(null);

  async function regenerate() {
    setBusy(true);
    setError("");
    try {
      setProposal(await post<Proposal>(`${basePath}/mindmap/branch`, { nodeId: node.id, ...(instruction.trim() ? { instruction: instruction.trim() } : {}) }));
    } catch (e) {
      setError(messageOf(e));
    } finally {
      setBusy(false);
    }
  }

  const add = (next: MindNode[], id: string) => { setNodes(next, t("mapAdded")); select(id); };
  const kind = t(node.depth === 0 ? "mapRoot" : node.depth === 1 ? "mapChunk" : "mapCard");

  return (
    <section className="ld-card mm-node-card" aria-labelledby="mm-node-h">
      <header className="ld-head">
        <h3 id="mm-node-h">{t("mapNodeTitle")}</h3>
        <span className="chip">{kind}</span>
      </header>
      {readOnly ? <Text id="mm-label" label={t("nodeLabel")} lang={lang} readOnly value={node.label} onChange={() => undefined} /> : (
        <div className="fx">
          <label className="fx-label" htmlFor="mm-label">{t("nodeLabel")}</label>
          <input id="mm-label" lang={lang} maxLength={60} value={node.label}
            onChange={(e) => setNodes(patchNode(nodes, node.id, { label: e.target.value }))}
            onKeyDown={(e) => { if (e.key === "Enter" || e.key === "Escape") { e.preventDefault(); select(node.id); } }} />
        </div>
      )}
      {node.depth === 2 && (
        <>
          <Text id="mm-def" label={t("termDefinition")} multiline lang={lang} readOnly={readOnly} value={node.definition ?? ""} onChange={(v) => setNodes(patchNode(nodes, node.id, { definition: v }))} />
          <Text id="mm-ex" label={t("termExample")} multiline lang={lang} readOnly={readOnly} value={node.example ?? ""} onChange={(v) => setNodes(patchNode(nodes, node.id, { example: v }))} />
        </>
      )}
      <ParagraphPicker id="mm-p" value={node.paragraphIds} paragraphs={draft.content.paragraphs} language={lang} disabled={readOnly} onChange={(v) => setNodes(patchNode(nodes, node.id, { paragraphIds: v }))} />
      {!readOnly && (
        <div className="mm-actions">
          <div role="group" aria-label={t("mapAddGroup")}>
            <button className="small" disabled={node.depth >= 2} onClick={() => { const id = newId(); add(addChild(nodes, node.id, id, t("mapNewNode"), node.paragraphIds.slice(0, 1)), id); }}><Icon name="plus" size={14} /> {t("addNode")}</button>
            <button className="small" disabled={node.depth === 0} onClick={() => { const id = newId(); add(addSibling(nodes, node.id, id, t("mapNewNode")), id); }}><Icon name="plus" size={14} /> {t("mapAddSibling")}</button>
          </div>
          <div role="group" aria-label={t("mapMoveGroup")}>
            <button className="small" disabled={node.depth === 0} onClick={() => setNodes(move(nodes, node.id, -1), t("mapMoved"))}>{t("moveUp")}</button>
            <button className="small" disabled={node.depth === 0} onClick={() => setNodes(move(nodes, node.id, 1), t("mapMoved"))}>{t("moveDown")}</button>
            <button className="small" disabled={node.depth === 0} onClick={() => setNodes(indent(nodes, node.id), t("mapMoved"))}>{t("indent")}</button>
            <button className="small" disabled={node.depth < 2} onClick={() => setNodes(outdent(nodes, node.id), t("mapMoved"))}>{t("outdent")}</button>
          </div>
          <button className="small danger" disabled={node.depth === 0} onClick={() => remove(node)}>{t("deleteNode")}<span className="sr-only"> {node.label}</span></button>
        </div>
      )}

      {!readOnly && node.depth > 0 && (
        <details className="mm-regen">
          <summary><Icon name="sparkle" size={16} /> {t("mapRegenTitle")}</summary>
          <p className="fx-hint">{t(node.depth === 1 ? "mapRegenHelpChunk" : "mapRegenHelpCard")}</p>
          <div className="fx">
            <label className="fx-label" htmlFor="mm-instr">{t("mapRegenHint")}</label>
            <input id="mm-instr" maxLength={300} value={instruction} onChange={(e) => setInstruction(e.target.value)} />
          </div>
          <button className="small" disabled={busy} onClick={() => void regenerate()}>{busy ? t("mapRegenBusy") : t("mapRegenButton")}</button>
          {error && <p className="notice" role="alert">{error}</p>}
          {proposal && (
            <div className="mm-proposal" role="region" aria-label={t("mapRegenCompare")}>
              <div className="mm-compare">
                <div><h4>{t("mapBefore")}</h4><BranchList nodes={proposal.before} lang={lang} /></div>
                <div><h4>{t("mapAfter")}</h4><BranchList nodes={proposal.after} lang={lang} /></div>
              </div>
              <div className="row">
                <button className="primary small" onClick={() => { setNodes(replaceBranch(nodes, proposal.branchId, proposal.after), t("mapRegenAccepted")); setProposal(null); }}>{t("mapAccept")}</button>
                <button className="small" onClick={() => setProposal(null)}>{t("mapDiscard")}</button>
              </div>
            </div>
          )}
        </details>
      )}
    </section>
  );
}

function BranchList({ nodes, lang }: { nodes: MindNode[]; lang: string }) {
  const top = nodes[0]?.depth ?? 0;
  return (
    <ul className="mm-branch">
      {nodes.map((n) => (
        <li key={n.id} style={{ marginLeft: (n.depth - top) * 16 }} lang={lang}>
          <strong>{n.label}</strong>
          {n.definition && <span className="muted"> · {n.definition}</span>}
          <span className="muted"> ({shortId(n.paragraphIds.join(", "))})</span>
        </li>
      ))}
    </ul>
  );
}

// ---------------------------------------------------------------- the map (visual, mouse and touch)

function MapCanvas({ nodes, lang, selectedId, readOnly, onSelect, onDrop }: {
  nodes: MindNode[]; lang: string; selectedId?: string; readOnly: boolean;
  onSelect: (id: string) => void; onDrop: (id: string, newParentId: string) => void;
}) {
  const tree = useMemo(() => buildTree(nodes), [nodes]);
  const sizes = useMemo(() => new Map(nodes.map((n) => [n.id, sizeOf(n)])), [nodes]);
  const pos = useMemo(() => layout(tree, allParents(tree), sizes), [tree, sizes]);
  const box = useMemo(() => bounds(pos, sizes), [pos, sizes]);
  const svgRef = useRef<SVGSVGElement>(null);
  const [drag, setDrag] = useState<{ id: string; x: number; y: number; over?: string; moved: boolean } | null>(null);
  const pad = 16;
  const [zoom, setZoom] = useState(1);
  const zoomTo = (z: number) => setZoom(Math.min(3, Math.max(1, Math.round(z * 4) / 4)));

  const toWorld = (e: React.PointerEvent) => {
    const svg = svgRef.current!;
    const pt = svg.createSVGPoint();
    pt.x = e.clientX;
    pt.y = e.clientY;
    const m = svg.getScreenCTM();
    const w = m ? pt.matrixTransform(m.inverse()) : pt;
    return { x: w.x, y: w.y };
  };
  const hit = (x: number, y: number, except: string) => nodes.find((n) => {
    if (n.id === except) return false;
    const p = pos.get(n.id), s = sizes.get(n.id);
    return p && s && x >= p.x && x <= p.x + s.w && y >= p.y && y <= p.y + s.h;
  })?.id;

  const colour = (id: string) => { const i = branchIndex(tree, id); return i < 0 ? "var(--primary)" : BRANCH_COLOURS[i % BRANCH_COLOURS.length]; };
  const at = (id: string): Pos => pos.get(id) ?? { x: 0, y: 0 };

  return (
    <section className="mm-pane mm-canvas" aria-labelledby="mm-map-h">
      <h3 id="mm-map-h" className="sr-only">{t("mapCanvas")}</h3>
      <div className="mm-zoom">
        <p className="fx-hint">{readOnly ? t("mapCanvasHelpRead") : t("mapCanvasHelp")}</p>
        <button type="button" className="icon-btn" disabled={zoom <= 1} aria-label={t("zoomOut")} onClick={() => zoomTo(zoom - 0.25)}>−</button>
        <span>{Math.round(zoom * 100)}%</span>
        <button type="button" className="icon-btn" disabled={zoom >= 3} aria-label={t("zoomIn")} onClick={() => zoomTo(zoom + 0.25)}>+</button>
        <button type="button" className="small" disabled={zoom === 1} onClick={() => setZoom(1)}>{t("zoomFit")}</button>
      </div>
      <div className="mm-scroll" tabIndex={0} role="group" aria-label={t("mapCanvas")}>
      <svg ref={svgRef} role="img" aria-label={t("mapCanvasLabel", { n: nodes.length })}
        viewBox={`${box.x - pad} ${box.y - pad} ${box.w + pad * 2} ${box.h + pad * 2}`} style={{ width: `${zoom * 100}%`, height: "auto", maxHeight: zoom === 1 ? 640 : undefined, touchAction: drag ? "none" : "pan-x pan-y" }}
        onPointerMove={(e) => {
          if (!drag) return;
          const w = toWorld(e);
          const over = hit(w.x, w.y, drag.id);
          setDrag({ ...drag, x: w.x, y: w.y, over: over && canReparent(nodes, drag.id, over) ? over : undefined, moved: drag.moved || Math.abs(w.x - drag.x) + Math.abs(w.y - drag.y) > 4 });
        }}
        onPointerUp={() => {
          if (drag?.moved && drag.over) onDrop(drag.id, drag.over);
          setDrag(null);
        }}
        onPointerLeave={() => setDrag(null)}>
        {nodes.filter((n) => n.parentId && pos.has(n.parentId)).map((n) => (
          <path key={`e-${n.id}`} d={edgePath(at(n.parentId!), sizes.get(n.parentId!)!, at(n.id), sizes.get(n.id)!)} fill="none" stroke={colour(n.id)} strokeOpacity={0.5} strokeWidth={2} />
        ))}
        {nodes.map((n) => {
          const p = at(n.id), s = sizes.get(n.id)!;
          const isSel = n.id === selectedId, isDrop = drag?.over === n.id, isDragged = drag?.id === n.id && drag.moved;
          return (
            <g key={n.id} transform={`translate(${p.x} ${p.y})`} className="mm-node" style={{ cursor: readOnly || n.depth === 0 ? "pointer" : "grab", opacity: isDragged ? 0.4 : 1 }}
              onPointerDown={(e) => {
                onSelect(n.id);
                if (readOnly || n.depth === 0) return;
                (e.currentTarget.ownerSVGElement as SVGSVGElement).setPointerCapture?.(e.pointerId);
                const w = toWorld(e);
                setDrag({ id: n.id, x: w.x, y: w.y, moved: false });
              }}>
              <rect width={s.w} height={s.h} rx={n.depth === 2 ? 10 : 14} fill={n.depth === 0 ? colour(n.id) : "var(--surface)"}
                stroke={isDrop ? "var(--success)" : isSel ? "var(--text)" : colour(n.id)} strokeWidth={isSel || isDrop ? 3 : 1.5} strokeDasharray={isDrop ? "6 3" : undefined} />
              <text x={12} y={s.h / 2} dominantBaseline="central" fontSize={n.depth === 0 ? 15 : 13} fontWeight={n.depth < 2 ? 600 : 400}
                fill={n.depth === 0 ? "var(--on-primary)" : "var(--text)"} lang={lang}>
                {[...n.label].length > 28 ? `${[...n.label].slice(0, 27).join("")}…` : n.label}
                {!n.paragraphIds.length ? " ⚠" : ""}
              </text>
            </g>
          );
        })}
        {drag?.moved && (
          <g pointerEvents="none" transform={`translate(${drag.x + 8} ${drag.y + 8})`}>
            <rect width={sizes.get(drag.id)!.w} height={sizes.get(drag.id)!.h} rx={12} fill="var(--surface)" stroke="var(--primary)" strokeDasharray="4 3" opacity={0.9} />
            <text x={12} y={sizes.get(drag.id)!.h / 2} dominantBaseline="central" fontSize={13} fill="var(--text)" lang={lang}>{nodes.find((n) => n.id === drag.id)?.label.slice(0, 24)}</text>
          </g>
        )}
      </svg>
      </div>
    </section>
  );
}
