import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { hasVoice, useAudio } from "../../audio/AudioProvider";
import { sentenceItem } from "../../audio/queue";
import { db, updateProgress } from "../../db/db";
import { t } from "../../i18n";
import type { MindNode } from "../../lib/types";
import { useChapter } from "../../state/chapter";
import { useLive, useSizeClass } from "../../state/hooks";
import { Icon } from "../Icon";
import { MindCanvas, type CanvasApi } from "./MindCanvas";
import { allParents, ancestors, buildTree, expandToLevel, visibleOrder } from "./mapLayout";
import { downloadMapImage } from "./mapExport";
import { useApp } from "../../state/app";
import { rateItem } from "../../state/reviews";
import { nodeClue } from "../../lib/srs";

type Filter = "all" | "exam" | "weak" | "terms";
type MapView = "map" | "tree" | "outline";
const FILTERS: Filter[] = ["all", "exam", "weak", "terms"];
const VIEWS: MapView[] = ["map", "tree", "outline"];

const storeKey = (chapterId: string) => `alp.mm.${chapterId}`;
function loadSaved(chapterId: string): { expanded?: string[]; view?: MapView } {
  try {
    return JSON.parse(localStorage.getItem(storeKey(chapterId)) ?? "{}") as { expanded?: string[]; view?: MapView };
  } catch {
    return {};
  }
}

/** Full-screen mind map (plan 4.5): Map, Tree and Outline views of one shared state, node details, deep links. */
export default function MapPage() {
  const ch = useChapter();
  const { data, level, openParagraph, askAbout, closeTool, nodeParam, setNodeParam } = ch;
  const audio = useAudio();
  const size = useSizeClass();
  const lang = data.content.targetLanguage;
  const chapterId = data.pack.chapterId;
  const nodes = data.mindmap.nodes;
  const progress = useLive(() => db.progress.get(chapterId), [chapterId], undefined);
  const saved = useMemo(() => loadSaved(chapterId), [chapterId]);

  const [filter, setFilter] = useState<Filter>("all");
  const [view, setView] = useState<MapView>(saved.view && VIEWS.includes(saved.view) ? saved.view : "map");
  const [memory, setMemory] = useState(false);
  const [revealed, setRevealed] = useState<Set<string>>(new Set());
  /** Memory-test answers this visit: node id -> remembered (feeds the review queue, plan 6.1). */
  const [recalled, setRecalled] = useState<Map<string, boolean>>(new Map());
  const app = useApp();
  const [announce, setAnnounce] = useState("");
  const canvas = useRef<CanvasApi | null>(null);
  const heading = useRef<HTMLHeadingElement>(null);

  const weakParagraphs = useMemo(() => {
    const latest = new Map<string, boolean>();
    for (const r of progress?.quizResults ?? []) latest.set(r.quizId, r.correct);
    const ids = new Set<string>();
    for (const q of data.study.quiz) if (latest.get(q.id) === false) q.paragraphIds.forEach((p) => ids.add(p));
    return ids;
  }, [progress, data.study.quiz]);

  const keep = useMemo(() => {
    const ok = (n: MindNode): boolean =>
      filter === "all" ? true : filter === "exam" ? !!n.examImportant : filter === "terms" ? !!n.termId : n.paragraphIds.some((p) => weakParagraphs.has(p));
    const out = new Set<string>();
    const byId = new Map(nodes.map((n) => [n.id, n]));
    for (const n of nodes) {
      if (!ok(n)) continue;
      for (let c: MindNode | undefined = n; c; c = c.parentId ? byId.get(c.parentId) : undefined) out.add(c.id);
    }
    return out;
  }, [nodes, filter, weakParagraphs]);

  const tree = useMemo(() => buildTree(nodes, keep), [nodes, keep]);
  const [expanded, setExpanded] = useState<Set<string>>(() => {
    const full = buildTree(nodes);
    const start = saved.expanded ? new Set(saved.expanded.filter((id) => full.byId.has(id))) : expandToLevel(full, 2);
    if (nodeParam && full.byId.has(nodeParam)) ancestors(full, nodeParam).forEach((a) => start.add(a));
    return start;
  });
  const order = useMemo(() => visibleOrder(tree, expanded), [tree, expanded]);
  const selected = nodeParam && tree.byId.has(nodeParam) ? nodeParam : null;
  const [focusId, setFocusId] = useState<string | null>(selected ?? tree.roots[0]?.id ?? null);

  useEffect(() => {
    try {
      localStorage.setItem(storeKey(chapterId), JSON.stringify({ expanded: [...expanded], view }));
    } catch {
      /* not remembered */
    }
  }, [expanded, view, chapterId]);

  useEffect(() => {
    heading.current?.focus();
  }, []);

  // Escape leaves the map (unless a node sheet is open, then it closes the sheet first).
  useEffect(() => {
    const on = (e: KeyboardEvent) => {
      if (e.key !== "Escape" || e.defaultPrevented) return;
      if (selected) setNodeParam(undefined);
      else closeTool();
    };
    window.addEventListener("keydown", on);
    return () => window.removeEventListener("keydown", on);
  }, [selected, setNodeParam, closeTool]);

  const label = (n: MindNode) => n.label;
  const hidden = useCallback((n: MindNode) => memory && n.depth > 0 && !revealed.has(n.id), [memory, revealed]);

  // The map step is done once it was opened and two of its branches were looked at.
  const looked = useCallback(
    (id?: string) => {
      const byId = new Map(nodes.map((n) => [n.id, n]));
      let branch = id ? byId.get(id) : undefined;
      while (branch && branch.depth > 1) branch = branch.parentId ? byId.get(branch.parentId) : undefined;
      const seen = branch?.depth === 1 ? branch.id : undefined;
      void updateProgress(chapterId, (p) => {
        p.mapSeen = [...new Set([...(p.mapSeen ?? []), ...(seen ? [seen] : [])])];
      });
    },
    [nodes, chapterId],
  );
  useEffect(() => looked(nodeParam), [looked, nodeParam]);

  const toggle = useCallback(
    (id: string, open?: boolean) => {
      const n = tree.byId.get(id);
      const kids = tree.children.get(id)?.length ?? 0;
      if (!n || !kids) return;
      looked(id);
      setExpanded((prev) => {
        const next = new Set(prev);
        const willOpen = open ?? !next.has(id);
        if (willOpen) next.add(id);
        else next.delete(id);
        setAnnounce(t(willOpen ? "mm.announce.expanded" : "mm.announce.collapsed", { label: hidden(n) ? t("mm.hidden") : n.label, n: kids }));
        return next;
      });
      canvas.current?.anchor(id);
    },
    [tree, hidden, looked],
  );

  const select = useCallback(
    (id: string | null) => {
      setNodeParam(id ?? undefined);
      if (id) setFocusId(id);
    },
    [setNodeParam],
  );

  const setAll = (next: Set<string>, message: string) => {
    canvas.current?.anchor(null);
    setExpanded(next);
    setAnnounce(message);
    window.setTimeout(() => canvas.current?.fit(), 300);
  };

  const savePicture = async () => {
    try {
      const r = await downloadMapImage(canvas.current?.snapshot(), chapterId);
      if (r) app.say(t(r === "shared" ? "share.shared" : r === "downloaded" ? "mm.saved" : "share.cancelled"));
    } catch {
      app.say(t("share.failed"));
    }
  };

  const sel = selected ? tree.byId.get(selected) : undefined;
  const canHear = !!sel && (data.pack.audioReady || hasVoice(lang));
  const hear = () => {
    const sentence = data.content.paragraphs.find((p) => p.id === sel?.paragraphIds[0])?.sentences[0];
    if (sentence) audio.play(sentenceItem(data, level, sentence.id));
  };
  const wide = size !== "compact" && size !== "medium";

  const outline = (parent: string | null): React.ReactNode => {
    const list = parent === null ? tree.roots : (tree.children.get(parent) ?? []);
    if (!list.length) return null;
    return (
      <ul>
        {list.map((n) => (
          <li key={n.id} lang={lang}>
            <strong>{hidden(n) ? t("mm.hidden") : n.label}</strong>
            {!hidden(n) && n.definition && <span>: {n.definition}</span>}
            {!hidden(n) && n.example && <em className="plain"> ({t("mm.example")}: {n.example})</em>}
            {outline(n.id)}
          </li>
        ))}
      </ul>
    );
  };

  return (
    <section className="map-page" aria-labelledby="map-h" data-view={view}>
      <header className="map-toolbar">
        <button type="button" className="icon-btn ghost" onClick={closeTool} aria-label={t("mm.exit")}>
          <Icon name="chevron-left" />
        </button>
        <h2 id="map-h" ref={heading} tabIndex={-1} className="map-title">{t("tile.mindmap")}</h2>
        <div role="group" aria-label={t("mm.views")} className="seg map-views">
          {VIEWS.map((v) => (
            <button key={v} type="button" className="seg-btn" aria-pressed={view === v} onClick={() => setView(v)}>
              {t(`mm.view.${v}`)}
            </button>
          ))}
        </div>
        <div className="map-actions" role="group" aria-label={t("mm.actions")}>
          <button type="button" className="mini-btn" onClick={() => setAll(allParents(tree), t("mm.announce.all_open"))}>
            <Icon name="unfold" size={18} />
            <span>{t("mm.expand_all")}</span>
          </button>
          <button type="button" className="mini-btn" onClick={() => setAll(new Set(), t("mm.announce.all_closed"))}>
            <Icon name="fold" size={18} />
            <span>{t("mm.collapse_all")}</span>
          </button>
          <div role="group" aria-label={t("mm.levels")} className="seg levels">
            {[1, 2, 3].map((n) => (
              <button key={n} type="button" className="seg-btn" onClick={() => setAll(expandToLevel(tree, n), t("mm.announce.level", { n }))} aria-label={t("mm.level", { n })}>
                {n}
              </button>
            ))}
          </div>
          {view === "map" && (
            <button type="button" className="mini-btn" onClick={() => void savePicture()}>
              <Icon name="download" size={18} />
              <span>{t("mm.download")}</span>
            </button>
          )}
        </div>
      </header>

      <div className="map-filters">
        <div role="group" aria-label={t("mm.filters")} className="chips">
          {FILTERS.map((f) => (
            <button key={f} type="button" className="chip" aria-pressed={filter === f} onClick={() => setFilter(f)}>
              {t(`mm.filter.${f}`)}
            </button>
          ))}
        </div>
        <label className="check">
          <input type="checkbox" checked={memory} onChange={(e) => { setMemory(e.target.checked); setRevealed(new Set()); setRecalled(new Map()); }} />
          <span>{t("mm.memory")}</span>
        </label>
      </div>
      {filter === "weak" && keep.size === 0 && <p className="muted pad-x">{t("mm.no_weak")}</p>}

      <div className={`map-body ${sel ? "has-detail" : ""}`} data-wide={wide}>
        <div className="map-main">
          {view === "map" && order.length > 0 && (
            <MindCanvas
              apiRef={canvas}
              tree={tree}
              order={order}
              expanded={expanded}
              selected={selected}
              focusId={focusId}
              setFocusId={setFocusId}
              onSelect={select}
              onToggle={toggle}
              hidden={hidden}
              label={label}
              lang={lang}
            />
          )}
          {view === "tree" && (
            <MindTree tree={tree} order={order} expanded={expanded} selected={selected} focusId={focusId} setFocusId={setFocusId} onSelect={select} onToggle={toggle} hidden={hidden} lang={lang} />
          )}
          {view === "outline" && <div className="outline map-outline">{outline(null)}</div>}
        </div>

        {sel && (
          <aside className={`node-detail ${wide ? "side" : "sheet"}`} aria-labelledby="node-h" lang={lang}>
            <div className="node-detail-head">
              <h3 id="node-h">{hidden(sel) ? t("mm.hidden") : sel.label}</h3>
              <button type="button" className="icon-btn ghost" onClick={() => select(null)} aria-label={t("mm.close_detail")}>
                <Icon name="close" size={18} />
              </button>
            </div>
            {hidden(sel) ? (
              <button type="button" className="btn" onClick={() => setRevealed((r) => new Set(r).add(sel.id))}>
                {t("mm.reveal")}
              </button>
            ) : (
              <>
                {sel.definition && <p>{sel.definition}</p>}
                {sel.example && (
                  <p>
                    <strong>{t("mm.example")}: </strong>
                    {sel.example}
                  </p>
                )}
                {memory && revealed.has(sel.id) && nodeClue(sel, nodes) && (
                  recalled.has(sel.id) ? (
                    <p className="muted small" role="status">{t("mm.recall_saved")}</p>
                  ) : (
                    <div className="recall" role="group" aria-label={t("mm.recall_q")} lang={document.documentElement.lang}>
                      <p><strong>{t("mm.recall_q")}</strong></p>
                      <div className="row">
                        {([true, false] as const).map((ok) => (
                          <button key={String(ok)} type="button" className={`btn ${ok ? "" : "ghost"}`} onClick={() => {
                            setRecalled((m) => new Map(m).set(sel.id, ok));
                            void rateItem(chapterId, "node", sel.id, ok ? "good" : "again", { short: !!app.profile.prefs.srsShort });
                          }}>
                            {ok ? t("mm.recall_yes") : t("mm.recall_no")}
                          </button>
                        ))}
                      </div>
                    </div>
                  )
                )}
                {sel.examImportant && <p className="badge warn">★ {t("mm.exam")}</p>}
                {(tree.children.get(sel.id)?.length ?? 0) > 0 && (
                  <p className="muted small">{t("mm.subtopics", { n: tree.children.get(sel.id)?.length ?? 0 })}</p>
                )}
                <div className="node-actions" lang={document.documentElement.lang}>
                  <button type="button" className="btn" onClick={() => askAbout(sel.label)}>
                    <Icon name="ask" size={18} /> {t("mm.ask")}
                  </button>
                  {sel.paragraphIds[0] && (
                    <button type="button" className="btn ghost" onClick={() => openParagraph(sel.paragraphIds[0])}>
                      <Icon name="chapter" size={18} /> {t("mm.jump")}
                    </button>
                  )}
                  {canHear && (
                    <button type="button" className="btn ghost" onClick={hear}>
                      <Icon name="listen" size={18} /> {t("mm.hear")}
                    </button>
                  )}
                </div>
              </>
            )}
          </aside>
        )}
      </div>
      <p className="sr-only" role="status" aria-live="polite">{announce}</p>
    </section>
  );
}

interface TreeProps {
  tree: ReturnType<typeof buildTree>;
  order: MindNode[];
  expanded: Set<string>;
  selected: string | null;
  focusId: string | null;
  setFocusId: (id: string) => void;
  onSelect: (id: string) => void;
  onToggle: (id: string, open?: boolean) => void;
  hidden: (n: MindNode) => boolean;
  lang: string;
}

/** Indented tree: the recommended view for screen readers (WAI-ARIA tree pattern). */
function MindTree({ tree, order, expanded, selected, focusId, setFocusId, onSelect, onToggle, hidden, lang }: TreeProps) {
  const moved = useRef(false);
  useEffect(() => {
    if (moved.current && focusId) document.getElementById(`mm-${focusId}`)?.focus();
    moved.current = false;
  }, [focusId, order]);

  const level = (n: MindNode) => ancestors(tree, n.id).length + 1;
  const kids = (n: MindNode) => tree.children.get(n.id)?.length ?? 0;
  const name = (n: MindNode) => (hidden(n) ? t("mm.hidden") : kids(n) ? t("mm.branch", { label: n.label, n: kids(n) }) : n.label);

  const onKey = (e: React.KeyboardEvent, idx: number) => {
    const n = order[idx];
    const go = (i: number) => {
      moved.current = true;
      setFocusId(order[Math.max(0, Math.min(order.length - 1, i))].id);
    };
    switch (e.key) {
      case "ArrowDown": e.preventDefault(); go(idx + 1); break;
      case "ArrowUp": e.preventDefault(); go(idx - 1); break;
      case "Home": e.preventDefault(); go(0); break;
      case "End": e.preventDefault(); go(order.length - 1); break;
      case "ArrowRight":
        e.preventDefault();
        if (kids(n) && !expanded.has(n.id)) onToggle(n.id, true);
        else if (kids(n)) go(idx + 1);
        break;
      case "ArrowLeft":
        e.preventDefault();
        if (kids(n) && expanded.has(n.id)) onToggle(n.id, false);
        else {
          const parent = order.findIndex((x) => x.id === n.parentId);
          if (parent >= 0) go(parent);
        }
        break;
      case "Enter":
      case " ":
        e.preventDefault();
        onSelect(n.id);
        break;
    }
  };

  return (
    <ul role="tree" aria-label={t("mm.tree")} className="tree">
      {order.map((n, idx) => (
        <li
          key={n.id}
          id={`mm-${n.id}`}
          role="treeitem"
          aria-level={level(n)}
          aria-expanded={kids(n) ? expanded.has(n.id) : undefined}
          aria-selected={selected === n.id}
          aria-label={name(n)}
          tabIndex={focusId === n.id || (!focusId && idx === 0) ? 0 : -1}
          className="tree-item"
          style={{ paddingInlineStart: `${(level(n) - 1) * 20 + 12}px` }}
          lang={lang}
          onKeyDown={(e) => onKey(e, idx)}
          onFocus={() => setFocusId(n.id)}
          onClick={() => {
            onSelect(n.id);
            if (kids(n)) onToggle(n.id);
          }}
        >
          <span aria-hidden="true" className="caret">{kids(n) ? (expanded.has(n.id) ? "▾" : "▸") : "•"}</span>
          <span aria-hidden="true">{hidden(n) ? "…" : n.label}</span>
          {n.examImportant && !hidden(n) && <span className="badge warn" aria-hidden="true"> ★</span>}
        </li>
      ))}
    </ul>
  );
}
