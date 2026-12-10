import { Icon } from "../components/Icon";
import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Ask } from "../components/Ask";
import { Dialog } from "../components/Dialog";
import { gridColumns, Splitter, usePaneLayout } from "../components/Panes";
import { Reader } from "../components/Reader";
import { Study } from "../components/Study";
import { getJson, readyPack, updateProgress } from "../db/db";
import { t } from "../i18n";
import type { AudioIndex, Content, Glossary, Mindmap, Qa, ReadingLevel, Study as StudyData } from "../lib/types";
import { useApp } from "../state/app";
import { ChapterContext, type ChapterData, type Tab } from "../state/chapter";
import { useReducedMotion, useSizeClass } from "../state/hooks";
import { back, chapterPath, go, navigate, type Route, type StudyTool } from "../state/router";
import { recordEvent, syncNow } from "../sync/outbox";
import { buildIndex } from "../tutor/search";
import { db } from "../db/db";
import { useLive } from "../state/hooks";

const MapPage = lazy(() => import("../components/study/MapPage"));

async function load(chapterId: string): Promise<ChapterData | null> {
  const pack = await readyPack(chapterId);
  if (!pack) return null;
  const v = pack.version;
  const [content, glossary, study, mindmap, qa, audio] = await Promise.all([
    getJson<Content>(chapterId, v, "content.json"),
    getJson<Glossary>(chapterId, v, "glossary.json"),
    getJson<StudyData>(chapterId, v, "study.json"),
    getJson<Mindmap>(chapterId, v, "mindmap.json"),
    getJson<Qa>(chapterId, v, "qa.json"),
    getJson<AudioIndex>(chapterId, v, "audio.json"),
  ]);
  if (!content || !glossary || !study || !mindmap || !qa) return null;
  return {
    pack, content, glossary, study, mindmap, qa, audio,
    terms: new Map(glossary.terms.map((x) => [x.id, x])),
    index: buildIndex(content, qa),
    classCode: pack.classCode,
  };
}

const tabOf = (route: Route): Tab => (route.tab === "ask" ? "ask" : route.tab === "study" ? "study" : "chapter");
const segOf = (tab: Tab) => (tab === "chapter" ? "read" : tab);
const PANES: Tab[] = ["chapter", "ask", "study"];

export function ChapterRoute({ route }: { route: Route }) {
  const chapterId = route.chapterId as string;
  const app = useApp();
  const size = useSizeClass();
  const [data, setData] = useState<ChapterData | null | undefined>(undefined);
  const [level, setLevel] = useState<ReadingLevel>(route.level ?? app.profile.prefs.level);
  const [term, setTerm] = useState<{ id: string; trigger: HTMLElement | null } | null>(null);
  const [pending, setPending] = useState<{ text: string; nonce: number } | null>(null);
  const reduced = useReducedMotion();
  const nonce = useRef(0);
  const workspace = useRef<HTMLDivElement>(null);
  const panes = usePaneLayout();
  const unseen = useLive(() => db.replies.filter((r) => !r.seen).count(), [], 0);
  const packVersion = app.packs.find((p) => p.chapterId === chapterId)?.version;
  const tab = tabOf(route);
  const highlight = route.paragraph ?? null;
  const wide = size !== "compact" && size !== "medium";

  useEffect(() => {
    let live = true;
    void load(chapterId).then((d) => live && setData(d));
    return () => {
      live = false;
    };
  }, [chapterId, packVersion]);

  useEffect(() => {
    if (route.level) setLevel(route.level);
  }, [route.level]);

  const opened = useRef<string | null>(null);
  useEffect(() => {
    if (!data || opened.current === `${chapterId}@${data.pack.version}`) return;
    opened.current = `${chapterId}@${data.pack.version}`;
    void updateProgress(chapterId, (p) => {
      p.opened = true;
      p.lastOpenedAt = new Date().toISOString();
    });
    void recordEvent("chapter_opened", { readingLevel: level }, { classCode: data.classCode, chapterId, chapterVersion: data.pack.version }).then(() => syncNow(data.classCode));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [data, chapterId]);

  // A paragraph in the URL (citation, map node, quiz "look here", deep link) is scrolled to and focused.
  useEffect(() => {
    if (!data || !highlight) return;
    const id = window.setTimeout(() => {
      const el = document.getElementById(`para-${highlight}`);
      el?.scrollIntoView({ block: "center", behavior: reduced ? "auto" : "smooth" });
      el?.focus({ preventScroll: true });
    }, 60);
    return () => window.clearTimeout(id);
  }, [data, highlight, reduced]);

  const setTab = useCallback((next: Tab) => navigate(chapterPath(chapterId, segOf(next)), { replace: true }), [chapterId]);
  const openParagraph = useCallback((paragraphId: string) => navigate(chapterPath(chapterId, "read", { p: paragraphId })), [chapterId]);
  const openTool = useCallback(
    (tool: StudyTool, params: Record<string, string | undefined> = {}) => navigate(chapterPath(chapterId, tool, params)),
    [chapterId],
  );
  const closeTool = useCallback(() => back(chapterPath(chapterId, "study")), [chapterId]);
  const setNodeParam = useCallback(
    (node: string | undefined) => navigate(chapterPath(chapterId, "map", { node }), { replace: true }),
    [chapterId],
  );

  const recordQuizResult = useCallback(
    (quizId: string, correct: boolean) => {
      if (!data) return;
      const q = data.study.quiz.find((x) => x.id === quizId);
      const hay = `${q?.stem ?? ""} ${q?.options.map((o) => o.text).join(" ") ?? ""}`.toLowerCase();
      const term = data.glossary.terms.some((x) => x.status === "locked" && (hay.includes(x.localized.toLowerCase()) || hay.includes(x.en.toLowerCase())));
      void updateProgress(chapterId, (p) => {
        p.quizResults = [...p.quizResults, { quizId, correct, at: new Date().toISOString(), ladder: app.profile.prefs.ladder, term }];
      });
    },
    [data, chapterId, app.profile.prefs.ladder],
  );

  const ctx = useMemo(
    () =>
      data
        ? {
            data, level,
            setLevel,
            tab, setTab,
            highlight,
            openParagraph,
            openTerm: (id: string, trigger?: HTMLElement | null) => setTerm({ id, trigger: trigger ?? null }),
            askAbout: (question: string) => {
              navigate(chapterPath(chapterId, "ask"));
              setPending({ text: question, nonce: ++nonce.current });
            },
            pendingQuestion: pending,
            recordQuizResult,
            tool: route.tool,
            openTool,
            closeTool,
            nodeParam: route.node,
            setNodeParam,
          }
        : null,
    [data, level, tab, setTab, highlight, openParagraph, pending, recordQuizResult, route.tool, route.node, openTool, closeTool, setNodeParam, chapterId],
  );

  if (data === undefined) {
    return (
      <div className="pad" role="status" aria-label={t("common.loading")}>
        <div className="skeleton" />
        <div className="skeleton short" />
      </div>
    );
  }
  if (!data || !ctx) {
    return (
      <div className="pad empty-state">
        <p>{t("chapter.missing")}</p>
        <button type="button" className="btn" onClick={() => go("/")}>{t("nav.home")}</button>
      </div>
    );
  }

  const termData = term ? data.terms.get(term.id) : undefined;
  const lang = data.content.targetLanguage;
  const support: Tab = tab === "study" ? "study" : "ask";

  const saveWord = async (id: string) => {
    await updateProgress(chapterId, (p) => {
      p.savedWords = [...new Set([...p.savedWords, id])];
    });
    await recordEvent("word_saved", { termId: id }, { classCode: data.classCode, chapterId, chapterVersion: data.pack.version });
    app.say(t("terms.saved"));
  };

  const paneHead = (id: Tab) => {
    const index = PANES.indexOf(id);
    const collapsed = wide && panes.layout.collapsed[index];
    return (
      <div className="panel-head">
        {size === "medium" ? (
          <div role="group" aria-label={t("tabs.label")} className="seg">
            {(["ask", "study"] as Tab[]).map((p) => (
              <button key={p} type="button" className="seg-btn" aria-pressed={support === p} onClick={() => setTab(p)}>
                {t(`tab.${p}`)}
                {p === "ask" && unseen > 0 && <span className="dot" aria-label={t("ask.new_replies", { n: unseen })}>{unseen}</span>}
              </button>
            ))}
          </div>
        ) : (
          <h2 className="panel-title" id={`pane-${id}`}>{t(`tab.${id}`)}</h2>
        )}
        {wide && (
          <button
            type="button"
            className="icon-btn ghost pane-toggle"
            aria-expanded={!collapsed}
            aria-label={t(collapsed ? "pane.show" : "pane.hide", { name: t(`tab.${id}`) })}
            onClick={() => panes.toggle(index)}
          >
            <Icon name={collapsed ? "expand" : "collapse"} size={18} />
          </button>
        )}
      </div>
    );
  };

  const collapsedRail = (id: Tab) => (
    <button type="button" className="pane-rail" onClick={() => panes.toggle(PANES.indexOf(id))} aria-label={t("pane.show", { name: t(`tab.${id}`) })} aria-expanded={false}>
      <Icon name={id} size={20} />
      <span className="pane-rail-label">{t(`tab.${id}`)}</span>
    </button>
  );

  const style = wide ? { gridTemplateColumns: gridColumns(panes.layout) } : undefined;

  return (
    <ChapterContext.Provider value={ctx}>
      <div className="workspace" data-tab={tab} data-support={support} data-size={size} ref={workspace} style={style} hidden={route.tool === "map"}>
        {size === "compact" && (
          <nav className="tabbar" aria-label={t("tabs.label")}>
            {PANES.map((id) => (
              <button
                key={id}
                type="button"
                id={`tab-${id}`}
                className={`tab tab-${id}`}
                aria-current={tab === id ? "page" : undefined}
                onClick={() => setTab(id)}
              >
                <Icon name={id} size={22} />
                <span>{t(`tab.${id}`)}</span>
                {id === "ask" && unseen > 0 && <span className="dot" aria-label={t("ask.new_replies", { n: unseen })}>{unseen}</span>}
              </button>
            ))}
          </nav>
        )}
        <section className="panel panel-chapter" aria-label={t("tab.chapter")}>
          <Reader />
        </section>
        {wide && <Splitter label={t("pane.resize", { a: t("tab.chapter"), b: t("tab.ask") })} layout={panes.layout} gap={0} container={workspace} onResize={panes.resize} onSetPair={panes.setPair} />}
        {wide && panes.layout.collapsed[1] ? (
          collapsedRail("ask")
        ) : (
          <section className="panel panel-ask" aria-labelledby={size === "medium" ? undefined : "pane-ask"} aria-label={size === "medium" ? t("tab.ask") : undefined}>
            {size !== "compact" && paneHead("ask")}
            {size === "compact" && <h2 className="panel-title">{t("tab.ask")}</h2>}
            <Ask />
          </section>
        )}
        {wide && <Splitter label={t("pane.resize", { a: t("tab.ask"), b: t("tab.study") })} layout={panes.layout} gap={1} container={workspace} onResize={panes.resize} onSetPair={panes.setPair} />}
        {wide && panes.layout.collapsed[2] ? (
          collapsedRail("study")
        ) : (
          <section className="panel panel-study" aria-labelledby={size === "medium" ? undefined : "pane-study"} aria-label={size === "medium" ? t("tab.study") : undefined}>
            {size !== "compact" && paneHead("study")}
            {size === "compact" && <h2 className="panel-title">{t("tab.study")}</h2>}
            <Study />
          </section>
        )}
      </div>
      {route.tool === "map" && (
        <Suspense fallback={<div className="map-page" role="status">{t("common.loading")}</div>}>
          <MapPage />
        </Suspense>
      )}
      {term && termData && (
        <Dialog title={termData.localized} trigger={term.trigger} onClose={() => setTerm(null)}>
          <p className="muted" lang="en">
            {termData.en} {termData.status === "locked" ? `· ${t("term.locked")}` : ""}
          </p>
          <p lang={lang}>{termData.definition}</p>
          <p lang={lang}>
            <strong>{t("mm.example")}: </strong>
            {termData.example}
          </p>
          <div className="dialog-actions">
            <button type="button" className="btn" onClick={() => void saveWord(termData.id)}>
              {t("terms.save")}
            </button>
            <button type="button" className="btn ghost" onClick={() => { setTerm(null); openTool("glossary", { term: termData.id }); }}>
              {t("terms.see_all")}
            </button>
          </div>
        </Dialog>
      )}
    </ChapterContext.Provider>
  );
}
