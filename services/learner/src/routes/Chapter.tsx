import { Icon } from "../components/Icon";
import { lazy, Suspense, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { AboutChapter, Tips } from "../components/ChapterAbout";
import { SourcePeek } from "../components/SourcePeek";
import { speak, useAudio } from "../audio/AudioProvider";
import { Ask } from "../components/Ask";
import { Dialog } from "../components/Dialog";
import { gridColumns, Splitter, usePaneLayout } from "../components/Panes";
import { Reader } from "../components/Reader";
import { Learn } from "../components/Learn";
import { getJson, readyPack, updateProgress, type PackRow } from "../db/db";
import { t } from "../i18n";
import type { AudioIndex, Content, Glossary, Mindmap, Qa, ReadingLevel, Study as StudyData } from "../lib/types";
import { noteWord } from "../state/activity";
import { useApp } from "../state/app";
import { ChapterContext, type ChapterData, type Tab } from "../state/chapter";
import { useReducedMotion, useSizeClass } from "../state/hooks";
import { back, cameFrom, chapterPath, go, navigate, parseHash, type ChapterTab, type Route, type StudyTool } from "../state/router";
import { recordEvent, syncNow } from "../sync/outbox";
import { buildIndex } from "../tutor/search";
import { hasEnglish, inEnglish, readsEnglish, type ChapterLanguage, type ChapterText } from "../lib/chapterLanguage";
import { cleanMindmap, cleanQa, cleanStudy } from "../lib/cleanIds";
import { db } from "../db/db";
import { useLive } from "../state/hooks";

const MapPage = lazy(() => import("../components/study/MapPage"));
const TeacherChat = lazy(() => import("../components/TeacherChat"));
const PagesViewer = lazy(() => import("../components/study/PagesViewer"));

interface Files extends ChapterText {
  pack: PackRow;
  audio: AudioIndex | undefined;
  /** The language chosen for this chapter, if the student chose one. */
  chosen: ChapterLanguage | undefined;
}

async function load(chapterId: string): Promise<Files | null> {
  const pack = await readyPack(chapterId);
  if (!pack) return null;
  const v = pack.version;
  const [content, glossary, study, mindmap, qa, audio, progress] = await Promise.all([
    getJson<Content>(chapterId, v, "content.json"),
    getJson<Glossary>(chapterId, v, "glossary.json"),
    getJson<StudyData>(chapterId, v, "study.json"),
    getJson<Mindmap>(chapterId, v, "mindmap.json"),
    getJson<Qa>(chapterId, v, "qa.json"),
    getJson<AudioIndex>(chapterId, v, "audio.json"),
    db.progress.get(chapterId),
  ]);
  if (!content || !glossary || !study || !mindmap || !qa) return null;
  return { pack, content, glossary, study, mindmap, qa, audio, chosen: progress?.language };
}

/** The chapter in the language it is read in. */
function inChosenLanguage(files: Files, fallback: ChapterLanguage | undefined): ChapterData {
  const english = readsEnglish(files.content, files.chosen, fallback);
  const { content, glossary, study, mindmap, qa } = english ? inEnglish(files) : files;
  const lang = content.targetLanguage;
  const answers = cleanQa(qa, lang);
  return {
    pack: files.pack, content, glossary, study: cleanStudy(study, lang), mindmap: cleanMindmap(mindmap, lang), qa: answers,
    // The recorded clips are in the class language; English is read by the phone's voice.
    audio: english ? undefined : files.audio,
    terms: new Map(glossary.terms.map((x) => [x.id, x])),
    index: buildIndex(content, answers),
    classCode: files.pack.classCode,
    language: english ? "en" : "class",
    classLanguage: files.content.targetLanguage,
    hasEnglish: hasEnglish(files.content),
  };
}

const tabOf = (route: Route): Tab => (route.tab === "ask" ? "ask" : route.tab === "read" ? "chapter" : "study");
const segOf = (tab: Tab): ChapterTab => (tab === "chapter" ? "read" : tab === "study" ? "learn" : "ask");
/** Side by side on wide screens: the text, the tutor, and Learn. */
const PANES: Tab[] = ["chapter", "ask", "study"];
/** The bar at the bottom of a phone, inside a chapter. */
const TABS: Tab[] = ["study", "chapter", "ask"];

export function ChapterRoute({ route }: { route: Route }) {
  const chapterId = route.chapterId as string;
  const app = useApp();
  const size = useSizeClass();
  const [files, setFiles] = useState<Files | null | undefined>(undefined);
  const fallback = app.profile.prefs.chapterLanguage;
  const data = useMemo(() => files && inChosenLanguage(files, fallback), [files, fallback]);
  const audio = useAudio();
  const [chosenLevel, setLevel] = useState<ReadingLevel>(route.level ?? app.profile.prefs.level);
  // Where there is English, "source" is the English chapter language, not a level of the class language.
  const level: ReadingLevel = chosenLevel === "source" && data?.hasEnglish ? "standard" : chosenLevel;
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
  const [peeked, setPeeked] = useState<string[] | null>(null);
  const [about, setAbout] = useState(false);
  const [tips, setTips] = useState(false);

  // On a phone the tabs share the page's scrolling, so each keeps its own place.
  const view = `${tab}:${route.tool ?? ""}`;
  const viewRef = useRef(view);
  const places = useRef<Record<string, number>>({});
  useEffect(() => {
    if (size !== "compact") return;
    const keep = () => {
      places.current[viewRef.current] = window.scrollY;
    };
    window.addEventListener("scroll", keep, { passive: true });
    return () => window.removeEventListener("scroll", keep);
  }, [size]);
  useLayoutEffect(() => {
    if (viewRef.current === view) return;
    viewRef.current = view;
    if (size === "compact") window.scrollTo(0, places.current[view] ?? 0);
  }, [view, size]);

  useEffect(() => {
    let live = true;
    void load(chapterId).then((d) => live && setFiles(d));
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
  }, [data?.pack.version, chapterId, highlight, reduced]); // eslint-disable-line react-hooks/exhaustive-deps

  const setLanguage = useCallback((next: ChapterLanguage) => {
    // The paragraph on screen stays where it is, although the text around it changes length.
    const here = [...document.querySelectorAll<HTMLElement>(".paras .para")].find((el) => el.offsetParent && el.getBoundingClientRect().bottom > 160);
    const top = here?.getBoundingClientRect().top ?? 0;
    audio.stop();
    setFiles((f) => f && { ...f, chosen: next });
    void updateProgress(chapterId, (p) => {
      p.language = next;
    });
    if (here) {
      window.requestAnimationFrame(() => window.requestAnimationFrame(() => {
        const same = document.getElementById(here.id);
        const box = same?.closest<HTMLElement>(".panel");
        const moved = (same?.getBoundingClientRect().top ?? top) - top;
        if (box && box.scrollHeight > box.clientHeight) box.scrollTop += moved;
        else window.scrollBy(0, moved);
      }));
    }
  }, [chapterId, audio]);

  // Switching tabs does not add to the history; going back to the tab this screen was opened from steps back to it.
  const setTab = useCallback((next: Tab) => {
    const to = chapterPath(chapterId, segOf(next));
    if (cameFrom(to)) history.back();
    else navigate(to, { replace: true });
  }, [chapterId]);
  const openParagraph = useCallback((paragraphId: string) => navigate(chapterPath(chapterId, "read", { p: paragraphId })), [chapterId]);
  const openTool = useCallback(
    (tool: StudyTool, params: Record<string, string | undefined> = {}) => navigate(chapterPath(chapterId, tool, params)),
    [chapterId],
  );
  // Closing the map with a topic open leaves both entries, the topic's and the map's.
  const closeTool = useCallback(() => back(chapterPath(chapterId, "learn"), cameFrom(chapterPath(chapterId, "map")) ? 2 : 1), [chapterId]);
  // Opening a topic adds one history entry, so Back closes the topic and keeps the map.
  const setNodeParam = useCallback((node: string | undefined) => {
    const { node: open, branch: b } = parseHash(window.location.hash);
    const to = chapterPath(chapterId, "map", { b, node });
    if (node) navigate(to, { replace: !!open });
    else if (cameFrom(to)) history.back();
    else navigate(to, { replace: true });
  }, [chapterId]);

  const recordQuizResult = useCallback(
    (quizId: string, correct: boolean) => {
      if (!data) return;
      const q = data.study.quiz.find((x) => x.id === quizId);
      const hay = `${q?.stem ?? ""} ${q?.options.map((o) => o.text).join(" ") ?? ""}`.toLowerCase();
      const term = data.glossary.terms.some((x) => x.status === "locked" && (hay.includes(x.localized.toLowerCase()) || hay.includes(x.en.toLowerCase())));
      void updateProgress(chapterId, (p) => {
        p.quizResults = [...p.quizResults, { quizId, correct, at: new Date().toISOString(), ladder: data.language === "en" ? 0 : app.profile.prefs.ladder, term }];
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
            setLanguage,
            tab, setTab,
            highlight,
            openParagraph,
            peek: (ids: string | string[]) => setPeeked([ids].flat()),
            openTerm: (id: string, trigger?: HTMLElement | null) => setTerm({ id, trigger: trigger ?? null }),
            askAbout: (quote: string) => {
              navigate(chapterPath(chapterId, "ask"));
              setPending({ text: quote, nonce: ++nonce.current });
            },
            pendingQuote: pending,
            recordQuizResult,
            tool: route.tool,
            only: route.only,
            openTool,
            closeTool,
            nodeParam: route.node,
            setNodeParam,
          }
        : null,
    [data, level, setLanguage, tab, setTab, highlight, openParagraph, pending, recordQuizResult, route.tool, route.node, route.only, openTool, closeTool, setNodeParam, chapterId],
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
  const firstVisit = size === "compact" && tab === "study" && !route.tool && !app.profile.tipsSeen;
  const lang = data.content.targetLanguage;
  const support: Tab = tab === "study" ? "study" : "ask";
  // Cards and quiz on a phone have the whole screen: their own close button, and no bars.
  const practising = size === "compact" && (route.tool === "cards" || route.tool === "quiz");
  // The map, the teacher chat and the book pages have the whole screen on every size.
  const fullScreen = route.tool === "map" || route.tool === "teacher" || route.tool === "pages";

  const saveWord = async (id: string) => {
    await updateProgress(chapterId, (p) => {
      p.savedWords = [...new Set([...p.savedWords, id])];
    });
    void noteWord(chapterId, id, true);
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
      {size === "compact" && !practising && !fullScreen && !(tab === "chapter" && !route.tool) && (
        <header className="chapter-bar">
          <button type="button" className="icon-btn ghost" onClick={() => back(route.tool ? chapterPath(chapterId, "learn") : "/")} aria-label={t("common.back")}>
            <Icon name="back" />
          </button>
          <h1>{data.pack.manifest.title}</h1>
          {!app.online && <span className="net off" role="status">{t("net.offline")}</span>}
        </header>
      )}
      <div className="workspace" data-tab={tab} data-support={support} data-size={size} data-practice={practising || undefined} ref={workspace} style={style} hidden={fullScreen}>
        <section className="panel panel-chapter" aria-label={t("tab.chapter")}>
          <Reader />
        </section>
        {wide && <Splitter label={t("pane.resize", { a: t("tab.chapter"), b: t("tab.ask") })} layout={panes.layout} gap={0} container={workspace} onResize={panes.resize} onSetPair={panes.setPair} />}
        {wide && panes.layout.collapsed[1] ? (
          collapsedRail("ask")
        ) : (
          <section className="panel panel-ask" aria-labelledby={size === "medium" ? undefined : "pane-ask"} aria-label={size === "medium" ? t("tab.ask") : undefined}>
            {size !== "compact" && paneHead("ask")}
            {size === "compact" && <h2 className="sr-only">{t("tab.ask")}</h2>}
            <Ask key={data.pack.chapterId} />
          </section>
        )}
        {wide && <Splitter label={t("pane.resize", { a: t("tab.ask"), b: t("tab.study") })} layout={panes.layout} gap={1} container={workspace} onResize={panes.resize} onSetPair={panes.setPair} />}
        {wide && panes.layout.collapsed[2] ? (
          collapsedRail("study")
        ) : (
          <section className="panel panel-study" aria-labelledby={size === "medium" ? undefined : "pane-study"} aria-label={size === "medium" ? t("tab.study") : undefined}>
            {size !== "compact" && paneHead("study")}
            {size === "compact" && !route.tool && <h2 className="sr-only">{t("tab.study")}</h2>}
            <Learn key={data.language} onAbout={() => setAbout(true)} onTips={() => setTips(true)} />
          </section>
        )}
      </div>
      {size === "compact" && route.tool !== "pages" && (
        <nav className="tabbar" aria-label={t("tabs.label")}>
          {TABS.map((id) => (
            <button key={id} type="button" id={`tab-${id}`} className={`tab tab-${id}`} aria-current={tab === id ? "page" : undefined} onClick={() => setTab(id)}>
              <Icon name={id} size={22} />
              <span>{t(`tab.${id}`)}</span>
              {id === "ask" && unseen > 0 && <span className="dot" aria-label={t("ask.new_replies", { n: unseen })}>{unseen}</span>}
            </button>
          ))}
        </nav>
      )}
      {peeked && <SourcePeek ids={peeked} onClose={() => setPeeked(null)} onRead={(id) => { setPeeked(null); navigate(chapterPath(chapterId, "read", { p: id }), { replace: !!history.state?.sheet }); }} onPage={(n) => { setPeeked(null); navigate(chapterPath(chapterId, "pages", { pg: String(n) }), { replace: !!history.state?.sheet }); }} />}
      {about && <AboutChapter onClose={() => setAbout(false)} />}
      {(tips || firstVisit) && <Tips onClose={() => setTips(false)} />}
      {route.tool === "map" && (
        <Suspense fallback={<div className="map-page" role="status">{t("common.loading")}</div>}>
          <MapPage branch={route.branch} />
        </Suspense>
      )}
      {route.tool === "teacher" && (
        <Suspense fallback={<div className="chat-page" role="status">{t("common.loading")}</div>}>
          <TeacherChat message={route.message} />
        </Suspense>
      )}
      {route.tool === "pages" && (
        <Suspense fallback={<div className="page-viewer" role="status">{t("common.loading")}</div>}>
          <PagesViewer pg={route.page} />
        </Suspense>
      )}
      {term && termData && (
        <Dialog sheet title={termData.localized} trigger={term.trigger} onClose={() => setTerm(null)}>
          <p className="muted" lang="en">
            {lang === "en" ? "" : termData.en} {termData.status === "locked" ? `${lang === "en" ? "" : "· "}${t("term.locked")}` : ""}
          </p>
          <p lang={lang}>{termData.definition}</p>
          <p lang={lang}>
            <strong>{t("mm.example")}: </strong>
            {termData.example}
          </p>
          <div className="dialog-actions">
            <button type="button" className="btn ghost" onClick={() => speak(termData.localized, lang)}>
              <Icon name="listen" size={18} /> {t("read.listen")}
            </button>
            <button type="button" className="btn" onClick={() => void saveWord(termData.id)}>
              {t("terms.save")}
            </button>
            <button type="button" className="btn ghost" onClick={() => { setTerm(null); navigate(chapterPath(chapterId, "glossary", { term: termData.id }), { replace: !!history.state?.sheet }); }}>
              {t("terms.see_all")}
            </button>
          </div>
        </Dialog>
      )}
    </ChapterContext.Provider>
  );
}
