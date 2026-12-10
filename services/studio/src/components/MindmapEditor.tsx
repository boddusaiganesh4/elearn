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
import { Field } from "@/components/common";
import { ParagraphPicker } from "@/components/ParagraphPicker";
import { addChild, addSibling, canReparent, indent, move, outdent, outlineProblems, patchNode, removeNode, reparent, replaceBranch } from "@/lib/web/outline";
import { messageOf, post } from "@/lib/web/api";
import { allParents, bounds, branchIndex, buildTree, edgePath, layout, type Pos, type Size } from "../../../../design/map-layout";
import type { Draft, MindNode } from "@/lib/types";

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

  return (
    <div className="mm-editor">
      <p className="muted">{t("mindmapHelp")}</p>
      <div role="status" aria-live="polite">
        {problems.length > 0 && <ul className="notice">{problems.map((p, i) => <li key={i}>{p}</li>)}</ul>}
        {status && <p className="hint">{status} {undo && !readOnly && <button className="small" onClick={() => { setNodes(undo.nodes, t("mapRestored", { label: undo.label })); setUndo(null); }}>{t("undoSentence")}</button>}</p>}
      </div>
      <div className="row" role="group" aria-label={t("mapView")}>
        <button className={view === "outline" ? "chip sel" : "chip"} aria-pressed={view === "outline"} onClick={() => setView("outline")}>{t("mapOutline")}</button>
        <button className={view === "map" ? "chip sel" : "chip"} aria-pressed={view === "map"} onClick={() => setView("map")}>{t("mapCanvas")}</button>
      </div>

      <div className="mm-grid">
        {view === "outline" ? (
          <section aria-labelledby="mm-ol-h" className="mm-pane">
            <h3 id="mm-ol-h" className="sr-only">{t("mapOutline")}</h3>
            <p className="hint keys-hint">{t("mapKeys")}</p>
            <ul role="tree" aria-label={t("mapOutline")} className="mm-tree" ref={treeRef} onKeyDown={onTreeKey}>
              {nodes.map((n) => (
                <li key={n.id} id={`mm-item-${n.id}`} role="treeitem" aria-level={n.depth + 1} aria-selected={n.id === selected?.id}
                  tabIndex={n.id === selected?.id ? 0 : -1} style={{ paddingLeft: 8 + n.depth * 22 }}
                  onClick={() => select(n.id)} onDoubleClick={() => rename(n.id)}>
                  <span aria-hidden="true" className="mm-bullet">{n.depth === 0 ? "●" : n.depth === 1 ? "◦" : "–"}</span>
                  <span lang={lang}>{n.label || <em className="muted">{t("mapUnnamed")}</em>}</span>
                  {!n.paragraphIds.length && <span className="chip bad">{t("mapNoCitation")}</span>}
                  <span className="muted mm-cites">{n.paragraphIds.join(", ")}</span>
                </li>
              ))}
            </ul>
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

  return (
    <section className="card mm-pane" aria-labelledby="mm-node-h">
      <h3 id="mm-node-h">{t("mapNodeTitle")} <span className="muted">({t(node.depth === 0 ? "mapRoot" : node.depth === 1 ? "mapChunk" : "mapCard")})</span></h3>
      <Field id="mm-label" label={t("nodeLabel")}>
        <input id="mm-label" lang={lang} maxLength={60} readOnly={readOnly} value={node.label}
          onChange={(e) => setNodes(patchNode(nodes, node.id, { label: e.target.value }))}
          onKeyDown={(e) => { if (e.key === "Enter" || e.key === "Escape") { e.preventDefault(); select(node.id); } }} />
      </Field>
      {node.depth === 2 && (
        <>
          <Field id="mm-def" label={t("termDefinition")}><textarea id="mm-def" lang={lang} readOnly={readOnly} value={node.definition ?? ""} onChange={(e) => setNodes(patchNode(nodes, node.id, { definition: e.target.value }))} /></Field>
          <Field id="mm-ex" label={t("termExample")}><textarea id="mm-ex" lang={lang} readOnly={readOnly} value={node.example ?? ""} onChange={(e) => setNodes(patchNode(nodes, node.id, { example: e.target.value }))} /></Field>
        </>
      )}
      <ParagraphPicker id="mm-p" value={node.paragraphIds} paragraphs={draft.content.paragraphs} disabled={readOnly} onChange={(v) => setNodes(patchNode(nodes, node.id, { paragraphIds: v }))} />
      {!readOnly && (
        <div className="row">
          <button className="small" disabled={node.depth >= 2} onClick={() => { const id = newId(); setNodes(addChild(nodes, node.id, id, t("mapNewNode"), node.paragraphIds.slice(0, 1)), t("mapAdded")); select(id); }}>{t("addNode")}</button>
          <button className="small" disabled={node.depth === 0} onClick={() => { const id = newId(); setNodes(addSibling(nodes, node.id, id, t("mapNewNode")), t("mapAdded")); select(id); }}>{t("mapAddSibling")}</button>
          <button className="small" disabled={node.depth === 0} onClick={() => setNodes(indent(nodes, node.id), t("mapMoved"))}>{t("indent")}</button>
          <button className="small" disabled={node.depth < 2} onClick={() => setNodes(outdent(nodes, node.id), t("mapMoved"))}>{t("outdent")}</button>
          <button className="small" disabled={node.depth === 0} onClick={() => setNodes(move(nodes, node.id, -1), t("mapMoved"))}>{t("moveUp")}</button>
          <button className="small" disabled={node.depth === 0} onClick={() => setNodes(move(nodes, node.id, 1), t("mapMoved"))}>{t("moveDown")}</button>
          <button className="small danger" disabled={node.depth === 0} onClick={() => remove(node)}>{t("deleteNode")}<span className="sr-only"> {node.label}</span></button>
        </div>
      )}

      {!readOnly && node.depth > 0 && (
        <div className="mm-regen">
          <h4>{t("mapRegenTitle")}</h4>
          <p className="hint">{t(node.depth === 1 ? "mapRegenHelpChunk" : "mapRegenHelpCard")}</p>
          <Field id="mm-instr" label={t("mapRegenHint")}><input id="mm-instr" maxLength={300} value={instruction} onChange={(e) => setInstruction(e.target.value)} /></Field>
          <button className="small" disabled={busy} onClick={() => void regenerate()}>{busy ? t("mapRegenBusy") : t("mapRegenButton")}</button>
          {error && <p className="notice" role="alert">{error}</p>}
          {proposal && (
            <div className="mm-proposal" role="region" aria-label={t("mapRegenCompare")}>
              <div className="mm-compare">
                <div><h5>{t("mapBefore")}</h5><BranchList nodes={proposal.before} lang={lang} /></div>
                <div><h5>{t("mapAfter")}</h5><BranchList nodes={proposal.after} lang={lang} /></div>
              </div>
              <div className="row">
                <button className="primary small" onClick={() => { setNodes(replaceBranch(nodes, proposal.branchId, proposal.after), t("mapRegenAccepted")); setProposal(null); }}>{t("mapAccept")}</button>
                <button className="small" onClick={() => setProposal(null)}>{t("mapDiscard")}</button>
              </div>
            </div>
          )}
        </div>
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
          <span className="muted"> ({n.paragraphIds.join(", ")})</span>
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
      <p className="hint">{readOnly ? t("mapCanvasHelpRead") : t("mapCanvasHelp")}</p>
      <svg ref={svgRef} role="img" aria-label={t("mapCanvasLabel", { n: nodes.length })}
        viewBox={`${box.x - pad} ${box.y - pad} ${box.w + pad * 2} ${box.h + pad * 2}`} style={{ width: "100%", height: "auto", maxHeight: 640, touchAction: drag ? "none" : "pan-y" }}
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
    </section>
  );
}
