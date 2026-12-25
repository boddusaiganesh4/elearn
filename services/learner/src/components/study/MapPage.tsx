import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import { hasVoice, useAudio } from "../../audio/AudioProvider";
import { sentenceItem } from "../../audio/queue";
import { db, updateProgress } from "../../db/db";
import { t } from "../../i18n";
import type { MindNode } from "../../lib/types";
import { useChapter } from "../../state/chapter";
import { useLive, useSizeClass } from "../../state/hooks";
import { closeSheet, Dialog } from "../Dialog";
import { Icon } from "../Icon";
import { MindCanvas, type CanvasApi } from "./MindCanvas";
import { allParents, ancestors, branchIndex, buildTree, expandToLevel, visibleOrder } from "./mapLayout";
import { downloadMapImage } from "./mapExport";
import { useApp } from "../../state/app";
import { rateItem } from "../../state/reviews";
import { nodeClue } from "../../lib/srs";
import { back, cameFrom, chapterPath, navigate } from "../../state/router";
import { Dock } from "../Footer";

type Filter = "all" | "exam" | "weak" | "terms";
type MapTab = "list" | "map";
const FILTERS: Filter[] = ["all", "exam", "weak", "terms"];
const TABS: MapTab[] = ["list", "map"];

const storeKey = (chapterId: string) => `alp.mm.${chapterId}`;
function loadSaved(chapterId: string): { expanded?: string[]; tab?: MapTab; meanings?: boolean } {
  try {
    return JSON.parse(localStorage.getItem(storeKey(chapterId)) ?? "{}") as { expanded?: string[]; tab?: MapTab; meanings?: boolean };
  } catch {
    return {};
  }
}

/**
 * The mind map (plan phase 6, UI §7.5). On a phone it opens as a list that can be read, one branch at a time; the
 * picture is one tap away. Both share the filter, the memory test and the topic details, which have their own address.
 */
export default function MapPage({ branch }: { branch?: string }) {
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
  const [tab, setTab] = useState<MapTab>(saved.tab && TABS.includes(saved.tab) ? saved.tab : size === "compact" ? "list" : "map");
  const [meanings, setMeanings] = useState(!!saved.meanings);
  const [memory, setMemory] = useState(false);
  const [revealed, setRevealed] = useState<Set<string>>(new Set());
  /** Memory-test answers this visit: node id -> remembered (feeds the review queue, plan 6.1). */
  const [recalled, setRecalled] = useState<Map<string, boolean>>(new Map());
  const [sheet, setSheet] = useState<"filter" | "menu" | null>(null);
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

  const full = useMemo(() => buildTree(nodes), [nodes]);
  const tree = useMemo(() => buildTree(nodes, keep), [nodes, keep]);
  const [expanded, setExpanded] = useState<Set<string>>(() => {
    const start = saved.expanded ? new Set(saved.expanded.filter((id) => full.byId.has(id))) : expandToLevel(full, 2);
    if (nodeParam && full.byId.has(nodeParam)) ancestors(full, nodeParam).forEach((a) => start.add(a));
    return start;
  });
  const order = useMemo(() => visibleOrder(tree, expanded), [tree, expanded]);
  const selected = nodeParam && tree.byId.has(nodeParam) ? nodeParam : null;
  const [focusId, setFocusId] = useState<string | null>(selected ?? tree.roots[0]?.id ?? null);

  /** The list starts at the main branches: the children of the chapter's topic. */
  const root = tree.roots.length === 1 ? tree.roots[0] : undefined;
  const branches = root ? (tree.children.get(root.id) ?? []) : tree.roots;
  const open = branch && tree.byId.has(branch) ? tree.byId.get(branch) : undefined;

  useEffect(() => {
    try {
      localStorage.setItem(storeKey(chapterId), JSON.stringify({ expanded: [...expanded], tab, meanings }));
    } catch {
      /* not remembered */
    }
  }, [expanded, tab, meanings, chapterId]);

  useEffect(() => {
    heading.current?.focus();
  }, []);

  /** Where the list goes when a branch is left: one level up, or the main branches. */
  const upFrom = useCallback(
    (n: MindNode) => {
      const parent = n.parentId ? full.byId.get(n.parentId) : undefined;
      return chapterPath(chapterId, "map", { b: parent?.parentId ? parent.id : undefined });
    },
    [full, chapterId],
  );
  const goTo = (to: string) => (cameFrom(to) ? history.back() : navigate(to, { replace: true }));

  // Escape closes what is on top: a topic's details, then an open branch, then the map.
  useEffect(() => {
    const on = (e: KeyboardEvent) => {
      if (e.key !== "Escape" || e.defaultPrevented) return;
      if (selected) setNodeParam(undefined);
      else if (open && tab === "list") back(upFrom(open));
      else closeTool();
    };
    window.addEventListener("keydown", on);
    return () => window.removeEventListener("keydown", on);
  }, [selected, setNodeParam, closeTool, open, tab, upFrom]);

  const label = (n: MindNode) => n.label;
  const hidden = useCallback((n: MindNode) => memory && n.depth > 0 && !revealed.has(n.id), [memory, revealed]);
  const shownName = (n: MindNode) => (hidden(n) ? "••••••" : n.label);

  // The map step is done once it was opened and two of its branches were looked at.
  const looked = useCallback(
    (id?: string) => {
      let at = id ? full.byId.get(id) : undefined;
      while (at && at.depth > 1) at = at.parentId ? full.byId.get(at.parentId) : undefined;
      const seen = at?.depth === 1 ? at.id : undefined;
      void updateProgress(chapterId, (p) => {
        p.mapSeen = [...new Set([...(p.mapSeen ?? []), ...(seen ? [seen] : [])])];
      });
    },
    [full, chapterId],
  );
  useEffect(() => looked(nodeParam), [looked, nodeParam]);
  useEffect(() => looked(branch), [looked, branch]);

  const toggle = useCallback(
    (id: string, openIt?: boolean) => {
      const n = tree.byId.get(id);
      const kids = tree.children.get(id)?.length ?? 0;
      if (!n || !kids) return;
      looked(id);
      setExpanded((prev) => {
        const next = new Set(prev);
        const willOpen = openIt ?? !next.has(id);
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

  /** Changes which branches of the picture are open, and shows the picture. */
  const setAll = (next: Set<string>, message: string) => {
    setTab("map");
    canvas.current?.anchor(null);
    setExpanded(next);
    setAnnounce(message);
    window.setTimeout(() => canvas.current?.home(), 350);
  };
  const seeAll = () => {
    canvas.current?.anchor(null);
    setExpanded(allParents(tree));
    setAnnounce(t("mm.announce.all_open"));
    window.setTimeout(() => canvas.current?.fit(), 350);
  };

  const savePicture = () => {
    const wait = tab === "map" ? 0 : 700; // the picture is drawn when the Map view opens
    setTab("map");
    window.setTimeout(async () => {
      try {
        const r = await downloadMapImage(canvas.current?.snapshot(), chapterId);
        if (r) app.say(t(r === "shared" ? "share.shared" : r === "downloaded" ? "mm.saved" : "share.cancelled"));
      } catch {
        app.say(t("share.failed"));
      }
    }, wait);
  };

  const toggleTest = () => {
    setMemory((on) => !on);
    setRevealed(new Set());
    setRecalled(new Map());
  };

  const canHear = (n: MindNode) => !!n.paragraphIds[0] && ((data.pack.audioReady && !!data.audio) || hasVoice(lang));
  const hear = (n: MindNode) => {
    const sentence = data.content.paragraphs.find((p) => p.id === n.paragraphIds[0])?.sentences[0];
    if (sentence) audio.play(sentenceItem(data, level, sentence.id));
  };
  const reveal = (n: MindNode) => setRevealed((r) => new Set(r).add(n.id));

  /** "Did you remember it?", once a hidden name has been shown. */
  const recall = (n: MindNode) =>
    memory && revealed.has(n.id) && nodeClue(n, nodes) ? (
      recalled.has(n.id) ? (
        <p className="muted small" role="status">{t("mm.recall_saved")}</p>
      ) : (
        <div className="recall" role="group" aria-label={t("mm.recall_q")} lang={document.documentElement.lang}>
          <p><strong>{t("mm.recall_q")}</strong></p>
          <div className="row">
            {([false, true] as const).map((ok) => (
              <button key={String(ok)} type="button" className={`btn ${ok ? "" : "ghost"}`} onClick={() => {
                setRecalled((m) => new Map(m).set(n.id, ok));
                void rateItem(chapterId, "node", n.id, ok ? "good" : "again", { short: !!app.profile.prefs.srsShort });
              }}>
                {ok ? t("mm.recall_yes") : t("mm.recall_no")}
              </button>
            ))}
          </div>
        </div>
      )
    ) : null;

  const actions = (n: MindNode) => (
    <div className="node-actions" lang={document.documentElement.lang}>
      {canHear(n) && (
        <button type="button" className="link-btn" onClick={() => hear(n)}>
          <Icon name="listen" size={18} /> {t("mm.hear")}
        </button>
      )}
      <button type="button" className="link-btn" onClick={() => askAbout(n.label)}>
        <Icon name="ask" size={18} /> {t("mm.ask")}
      </button>
      {n.paragraphIds[0] && (
        <button type="button" className="link-btn" onClick={() => openParagraph(n.paragraphIds[0])}>
          <Icon name="chapter" size={18} /> {t("mm.jump")}
        </button>
      )}
    </div>
  );

  const about = (n: MindNode) => (
    <>
      {n.definition && <p>{n.definition}</p>}
      {n.example && (
        <p>
          <strong>{t("mm.example")}: </strong>
          {n.example}
        </p>
      )}
    </>
  );

  const tone = (n: MindNode): CSSProperties => {
    const i = branchIndex(full, n.id);
    return { "--branch": i < 0 ? "var(--link)" : `var(--accent-${(i % 6) + 1})` } as CSSProperties;
  };

  /** One topic in the list, with everything that can be done with it. */
  const card = (n: MindNode, own = false) => {
    const kids = tree.children.get(n.id)?.length ?? 0;
    return (
      <article key={n.id} className="topic" style={tone(n)} aria-label={hidden(n) ? t("mm.hidden") : n.label} lang={lang}>
        <div className="topic-head">
          <h3>{shownName(n)}</h3>
          {n.examImportant && !hidden(n) && <span className="badge warn" lang={document.documentElement.lang}>★ {t("mm.exam")}</span>}
        </div>
        {hidden(n) ? (
          <>
            {n.definition && <p>{n.definition}</p>}
            <button type="button" className="btn ghost wide" lang={document.documentElement.lang} onClick={() => reveal(n)}>{t("mm.reveal")}</button>
          </>
        ) : (
          <>
            {about(n)}
            {memory ? recall(n) : actions(n)}
          </>
        )}
        {kids > 0 && !own && (
          <button type="button" className="link-btn" lang={document.documentElement.lang} onClick={() => navigate(chapterPath(chapterId, "map", { b: n.id }))}>
            {t("mm.subtopics", { n: kids })} <Icon name="chevron-right" size={18} />
          </button>
        )}
      </article>
    );
  };

  const outline = (parent: string): React.ReactNode => {
    const list = tree.children.get(parent) ?? [];
    if (!list.length) return null;
    return (
      <ul>
        {list.map((n) => (
          <li key={n.id} lang={lang}>
            <strong>{shownName(n)}</strong>
            {!hidden(n) && n.definition && <span>: {n.definition}</span>}
            {!hidden(n) && n.example && <em className="plain"> ({t("mm.example")}: {n.example})</em>}
            {outline(n.id)}
          </li>
        ))}
      </ul>
    );
  };

  const trail = open ? [...ancestors(tree, open.id)].reverse().filter((id) => tree.byId.get(id)?.parentId).map((id) => tree.byId.get(id) as MindNode) : [];
  const empty = tree.roots.length === 0 || (filter !== "all" && branches.length === 0);

  const list = open ? (
    <div className="map-list">
      <nav className="map-path" aria-label={t("mm.path")}>
        <button type="button" className="link-btn" onClick={() => goTo(chapterPath(chapterId, "map"))}>{t("tile.mindmap")}</button>
        {trail.map((n) => (
          <button key={n.id} type="button" className="link-btn" lang={lang} onClick={() => goTo(chapterPath(chapterId, "map", { b: n.id }))}>{shownName(n)}</button>
        ))}
        <b lang={lang}>{shownName(open)}</b>
      </nav>
      {(open.definition || !tree.children.get(open.id)?.length) && card(open, true)}
      {(tree.children.get(open.id) ?? []).map((n) => card(n))}
    </div>
  ) : (
    <div className="map-list">
      {root && <p className="map-root" lang={lang}>{root.label}</p>}
      <ul className="branches">
        {branches.map((n) => (
          <li key={n.id} style={tone(n)}>
            <button type="button" className="branch" onClick={() => navigate(chapterPath(chapterId, "map", { b: n.id }))}>
              <b lang={lang}>{shownName(n)}</b>
              <span className="branch-count" aria-label={t("mm.subtopics", { n: tree.children.get(n.id)?.length ?? 0 })}>{tree.children.get(n.id)?.length ?? 0}</span>
              <Icon name="chevron-right" size={18} />
            </button>
            {meanings && (
              <div className="outline branch-meanings" lang={lang}>
                {!hidden(n) && n.definition && <p>{n.definition}</p>}
                {outline(n.id)}
              </div>
            )}
          </li>
        ))}
      </ul>
    </div>
  );

  const sel = selected ? tree.byId.get(selected) : undefined;
  const wide = size !== "compact" && size !== "medium";

  return (
    <section className="map-page" aria-labelledby="map-h" data-view={tab}>
      <header className="map-toolbar">
        <button type="button" className="icon-btn ghost" onClick={() => (open && tab === "list" ? back(upFrom(open)) : closeTool())} aria-label={open && tab === "list" ? t("common.back") : t("mm.exit")}>
          <Icon name="chevron-left" />
        </button>
        <h2 id="map-h" ref={heading} tabIndex={-1} className="sr-only">{t("tile.mindmap")}</h2>
        <div role="group" aria-label={t("mm.views")} className="seg map-views">
          {TABS.map((v) => (
            <button key={v} type="button" className="seg-btn" aria-pressed={tab === v} onClick={() => setTab(v)}>
              {t(`mm.view.${v}`)}
            </button>
          ))}
        </div>
        <button type="button" className="icon-btn ghost" onClick={() => setSheet("menu")} aria-label={t("mm.actions")} aria-haspopup="dialog">
          <Icon name="more" />
        </button>
        <Dock small />
      </header>

      <div className={`map-body ${sel ? "has-detail" : ""}`} data-wide={wide}>
        <div className="map-main">
          {empty ? (
            <div className="map-empty">
              <p>{filter === "weak" ? t("mm.no_weak") : t("mm.no_match", { name: t(`mm.filter.${filter}`) })}</p>
              <button type="button" className="btn" onClick={() => setFilter("all")}>{t("mm.show_all")}</button>
            </div>
          ) : tab === "list" ? (
            list
          ) : (
            order.length > 0 && (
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
                onSeeAll={seeAll}
              />
            )
          )}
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
              <button type="button" className="btn" onClick={() => reveal(sel)}>
                {t("mm.reveal")}
              </button>
            ) : (
              <>
                {about(sel)}
                {recall(sel)}
                {sel.examImportant && <p className="badge warn">★ {t("mm.exam")}</p>}
                {(tree.children.get(sel.id)?.length ?? 0) > 0 && (
                  <p className="muted small">{t("mm.subtopics", { n: tree.children.get(sel.id)?.length ?? 0 })}</p>
                )}
                {actions(sel)}
              </>
            )}
          </aside>
        )}
      </div>

      <div className="map-foot">
        <button type="button" className="btn ghost" onClick={() => setSheet("filter")} aria-haspopup="dialog">
          {t("mm.show", { name: t(`mm.filter.${filter}`) })} ▾
        </button>
        <button type="button" className={`btn ${memory ? "" : "tonal"}`} onClick={toggleTest} aria-pressed={memory}>
          {memory ? t("mm.test_stop") : t("mm.test")}
        </button>
      </div>
      <p className="sr-only" role="status" aria-live="polite">{announce}</p>

      {sheet === "filter" && (
        <Dialog sheet title={t("mm.filters")} onClose={() => setSheet(null)}>
          <div className="attach-list">
            {FILTERS.map((f) => (
              <button key={f} type="button" aria-pressed={filter === f} onClick={() => { setFilter(f); closeSheet(() => setSheet(null)); }}>
                <b>{t(`mm.filter.${f}`)}</b>
              </button>
            ))}
          </div>
        </Dialog>
      )}
      {sheet === "menu" && (
        <Dialog sheet title={t("tile.mindmap")} onClose={() => setSheet(null)}>
          <div className="attach-list">
            <button type="button" onClick={() => { setAll(allParents(tree), t("mm.announce.all_open")); closeSheet(() => setSheet(null)); }}>
              <b>{t("mm.expand_all")}</b>
            </button>
            <button type="button" onClick={() => { setAll(new Set(), t("mm.announce.all_closed")); closeSheet(() => setSheet(null)); }}>
              <b>{t("mm.collapse_all")}</b>
            </button>
            <div className="map-levels" role="group" aria-label={t("mm.levels")}>
              <b>{t("mm.levels")}</b>
              <div className="seg levels">
                {[1, 2, 3].map((n) => (
                  <button key={n} type="button" className="seg-btn" onClick={() => { setAll(expandToLevel(tree, n), t("mm.announce.level", { n })); closeSheet(() => setSheet(null)); }} aria-label={t("mm.level", { n })}>
                    {n}
                  </button>
                ))}
              </div>
            </div>
            <button type="button" aria-pressed={meanings} onClick={() => { setMeanings((m) => !m); setTab("list"); closeSheet(() => setSheet(null)); }}>
              <b>{t("mm.meanings")}</b>
              <span>{t("mm.meanings_note")}</span>
            </button>
            <button type="button" onClick={() => { savePicture(); closeSheet(() => setSheet(null)); }}>
              <b>{t("mm.download")}</b>
            </button>
          </div>
        </Dialog>
      )}
    </section>
  );
}
