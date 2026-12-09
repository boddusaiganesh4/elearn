import { lazy, Suspense, useEffect, useMemo, useRef, useState } from "react";
import { hasVoice, useAudio } from "../../audio/AudioProvider";
import { sentenceItem } from "../../audio/queue";
import { db } from "../../db/db";
import { t } from "../../i18n";
import type { MindNode } from "../../lib/types";
import { useChapter } from "../../state/chapter";
import { useLive } from "../../state/hooks";

const Visual = lazy(() => import("./MindMapVisual"));

type Filter = "all" | "exam" | "weak" | "terms";
type View = "tree" | "outline" | "map";
const FILTERS: Filter[] = ["all", "exam", "weak", "terms"];

interface Row {
  node: MindNode;
  level: number;
  childCount: number;
}

export default function MindMap() {
  const { data, level, openParagraph, askAbout } = useChapter();
  const audio = useAudio();
  const lang = data.content.targetLanguage;
  const nodes = data.mindmap.nodes;
  const progress = useLive(() => db.progress.get(data.pack.chapterId), [data.pack.chapterId], undefined);
  const [filter, setFilter] = useState<Filter>("all");
  const [view, setView] = useState<View>("tree");
  const [memory, setMemory] = useState(false);
  const [revealed, setRevealed] = useState<Set<string>>(new Set());
  const root = nodes.find((n) => n.parentId === null);
  const [expanded, setExpanded] = useState<Set<string>>(new Set(root ? [root.id] : []));
  const [focusId, setFocusId] = useState<string | null>(root?.id ?? null);
  const [selected, setSelected] = useState<string | null>(null);
  const moved = useRef(false);

  const children = useMemo(() => {
    const m = new Map<string, MindNode[]>();
    for (const n of nodes) if (n.parentId) m.set(n.parentId, [...(m.get(n.parentId) ?? []), n]);
    return m;
  }, [nodes]);

  const weakParagraphs = useMemo(() => {
    const latest = new Map<string, boolean>();
    for (const r of progress?.quizResults ?? []) latest.set(r.quizId, r.correct);
    const ids = new Set<string>();
    for (const q of data.study.quiz) if (latest.get(q.id) === false) q.paragraphIds.forEach((p) => ids.add(p));
    return ids;
  }, [progress, data.study.quiz]);

  const matches = useMemo(() => {
    const ok = (n: MindNode): boolean =>
      filter === "all" ? true : filter === "exam" ? !!n.examImportant : filter === "terms" ? !!n.termId : n.paragraphIds.some((p) => weakParagraphs.has(p));
    const keep = new Set<string>();
    const byId = new Map(nodes.map((n) => [n.id, n]));
    for (const n of nodes) {
      if (!ok(n)) continue;
      for (let c: MindNode | undefined = n; c; c = c.parentId ? byId.get(c.parentId) : undefined) keep.add(c.id);
    }
    return keep;
  }, [nodes, filter, weakParagraphs]);

  const rows = useMemo(() => {
    const out: Row[] = [];
    const walk = (n: MindNode, lv: number) => {
      if (!matches.has(n.id)) return;
      const kids = (children.get(n.id) ?? []).filter((k) => matches.has(k.id));
      out.push({ node: n, level: lv, childCount: kids.length });
      if (expanded.has(n.id)) kids.forEach((k) => walk(k, lv + 1));
    };
    nodes.filter((n) => n.parentId === null).forEach((n) => walk(n, 1));
    return out;
  }, [nodes, children, matches, expanded]);

  useEffect(() => {
    if (moved.current && focusId) document.getElementById(`mm-${focusId}`)?.focus();
    moved.current = false;
  }, [focusId, rows]);

  const toggle = (id: string, open?: boolean) =>
    setExpanded((prev) => {
      const next = new Set(prev);
      if (open === undefined ? next.has(id) : !open) next.delete(id);
      else next.add(id);
      return next;
    });

  const hidden = (n: MindNode) => memory && n.depth > 0 && !revealed.has(n.id);
  const nameOf = (r: Row) => (hidden(r.node) ? t("mm.hidden") : r.childCount ? t("mm.branch", { label: r.node.label, n: r.childCount }) : r.node.label);

  const onKey = (e: React.KeyboardEvent, idx: number) => {
    const r = rows[idx];
    const go = (i: number) => {
      const target = rows[Math.max(0, Math.min(rows.length - 1, i))];
      moved.current = true;
      setFocusId(target.node.id);
    };
    switch (e.key) {
      case "ArrowDown": e.preventDefault(); go(idx + 1); break;
      case "ArrowUp": e.preventDefault(); go(idx - 1); break;
      case "Home": e.preventDefault(); go(0); break;
      case "End": e.preventDefault(); go(rows.length - 1); break;
      case "ArrowRight":
        e.preventDefault();
        if (r.childCount && !expanded.has(r.node.id)) toggle(r.node.id, true);
        else if (r.childCount) go(idx + 1);
        break;
      case "ArrowLeft":
        e.preventDefault();
        if (r.childCount && expanded.has(r.node.id)) toggle(r.node.id, false);
        else {
          const parent = rows.findIndex((x) => x.node.id === r.node.parentId);
          if (parent >= 0) go(parent);
        }
        break;
      case "Enter":
      case " ":
        e.preventDefault();
        setSelected(r.node.id);
        break;
    }
  };

  const sel = nodes.find((n) => n.id === selected);
  const canHear = !!sel && (data.pack.audioReady || hasVoice(lang));
  const hear = () => {
    const sentence = data.content.paragraphs.find((p) => p.id === sel?.paragraphIds[0])?.sentences[0];
    if (sentence) audio.play(sentenceItem(data, level, sentence.id));
  };

  const outline = (parent: string | null): React.ReactNode => {
    const list = nodes.filter((n) => n.parentId === parent && matches.has(n.id));
    if (!list.length) return null;
    return (
      <ul>
        {list.map((n) => (
          <li key={n.id} lang={lang}>
            <strong>{n.label}</strong>
            {n.definition && <span>: {n.definition}</span>}
            {n.example && <em className="plain"> ({t("mm.example")}: {n.example})</em>}
            {outline(n.id)}
          </li>
        ))}
      </ul>
    );
  };

  return (
    <div className="mindmap">
      <div role="group" aria-label={t("mm.filters")} className="chips">
        {FILTERS.map((f) => (
          <button key={f} type="button" className="chip" aria-pressed={filter === f} onClick={() => setFilter(f)}>
            {t(`mm.filter.${f}`)}
          </button>
        ))}
      </div>
      <div className="row">
        <div role="group" aria-label={t("mm.views")} className="seg">
          {(["tree", "outline", "map"] as View[]).map((v) => (
            <button key={v} type="button" className="seg-btn" aria-pressed={view === v} onClick={() => setView(v)}>
              {t(`mm.view.${v}`)}
            </button>
          ))}
        </div>
        <label className="check">
          <input type="checkbox" checked={memory} onChange={(e) => { setMemory(e.target.checked); setRevealed(new Set()); }} />
          <span>{t("mm.memory")}</span>
        </label>
      </div>
      {filter === "weak" && matches.size === 0 && <p className="muted">{t("mm.no_weak")}</p>}

      {view === "tree" && rows.length > 0 && (
        <ul role="tree" aria-label={t("mm.tree")} className="tree">
          {rows.map((r, idx) => (
            <li
              key={r.node.id}
              id={`mm-${r.node.id}`}
              role="treeitem"
              aria-level={r.level}
              aria-expanded={r.childCount ? expanded.has(r.node.id) : undefined}
              aria-selected={selected === r.node.id}
              aria-label={nameOf(r)}
              tabIndex={focusId === r.node.id || (!focusId && idx === 0) ? 0 : -1}
              className="tree-item"
              style={{ paddingInlineStart: `${(r.level - 1) * 20 + 12}px` }}
              lang={lang}
              onKeyDown={(e) => onKey(e, idx)}
              onFocus={() => setFocusId(r.node.id)}
              onClick={() => {
                setSelected(r.node.id);
                if (r.childCount) toggle(r.node.id);
              }}
            >
              <span aria-hidden="true" className="caret">{r.childCount ? (expanded.has(r.node.id) ? "▾" : "▸") : "•"}</span>
              <span aria-hidden="true">{hidden(r.node) ? "…" : r.node.label}</span>
              {r.node.examImportant && !hidden(r.node) && <span className="badge warn" aria-hidden="true"> ★</span>}
            </li>
          ))}
        </ul>
      )}
      {view === "outline" && <div className="outline">{outline(null)}</div>}
      {view === "map" && (
        <Suspense fallback={<p role="status">{t("common.loading")}</p>}>
          <Visual nodes={nodes.filter((n) => matches.has(n.id))} expanded={expanded} selectedId={selected} onToggle={(id) => toggle(id)} onSelect={setSelected} lang={lang} />
        </Suspense>
      )}

      {sel && (
        <section className="card node-card" aria-label={t("mm.card")} lang={lang}>
          <h3>{hidden(sel) ? t("mm.hidden") : sel.label}</h3>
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
              {sel.examImportant && <p className="badge warn">★ {t("mm.exam")}</p>}
              <div className="row" lang={document.documentElement.lang}>
                {canHear && (
                  <button type="button" className="btn ghost" onClick={hear}>
                    🔊 {t("mm.hear")}
                  </button>
                )}
                <button type="button" className="btn ghost" onClick={() => openParagraph(sel.paragraphIds[0])}>
                  {t("mm.jump")}
                </button>
                <button type="button" className="btn ghost" onClick={() => askAbout(sel.label)}>
                  {t("mm.ask")}
                </button>
              </div>
            </>
          )}
        </section>
      )}
    </div>
  );
}
