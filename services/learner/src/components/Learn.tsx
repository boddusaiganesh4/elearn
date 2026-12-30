import { Icon } from "./Icon";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { LanguagePicker } from "./LanguagePicker";
import { languageName } from "../lib/chapterLanguage";
import { db } from "../db/db";
import { chapterSteps, type StepId } from "../lib/path";
import { chapterPath, navigate } from "../state/router";
import { ChapterPath } from "./ChapterPath";
import { Flashcards } from "./study/Cards";
import Ladder from "./study/Ladder";
import { AtlasPreview as Atlas, CommonsPreview as Commons, DialoguePreview as Dialogue } from "./study/Previews";
import Quiz from "./study/Quiz";
import Summary from "./study/Summary";
import Voice from "./study/Voice";
import Words from "./study/Words";
import { nextDetail } from "./ChapterNow";
import { Dialog } from "./Dialog";
import { Row, Tone } from "./Rows";
import { ChapterScene } from "./ChapterScene";
import { InstallNotes } from "./InstallNotes";
import { published, type Published } from "../lib/library";
import { useChapterItem } from "../state/chapterItem";
import { t } from "../i18n";
import { useApp } from "../state/app";
import { useChapter } from "../state/chapter";
import { useLive, useSizeClass } from "../state/hooks";
import type { StudyTool } from "../state/router";

/** These draw their own close button, progress and title. */
const FRAMED: StudyTool[] = ["cards", "quiz", "voice"];

type PanelTool = Exclude<StudyTool, "map" | "teacher" | "pages">;

const VIEWS: Record<PanelTool, { title: string; node: ReactNode }> = {
  cards: { title: "tile.flashcards", node: <Flashcards /> },
  quiz: { title: "tile.quiz", node: <Quiz /> },
  glossary: { title: "tile.terms", node: <Words /> },
  summary: { title: "summary.title", node: <Summary /> },
  voice: { title: "tile.voice", node: <Voice /> },
  ladder: { title: "tile.ladder", node: <Ladder /> },
  dialogue: { title: "tile.dialogue", node: <Dialogue /> },
  atlas: { title: "tile.atlas", node: <Atlas /> },
  commons: { title: "tile.commons", node: <Commons /> },
};

/** What a page of its own is called, for the bar on a phone. */
export const toolTitle = (tool: StudyTool): string => t(VIEWS[tool as PanelTool]?.title ?? "tab.study");

type Refs = React.MutableRefObject<Record<string, HTMLButtonElement | null>>;

function Tile({ id, icon, tone, title, desc, wide, onOpen, refs }: { id: string; icon: string; tone: number; title: string; desc: string; wide?: boolean; onOpen: () => void; refs: Refs }) {
  return (
    <button type="button" className={wide ? "tile full" : "tile"} data-tile={id} ref={(el) => { refs.current[id] = el; }} onClick={onOpen}>
      <Tone icon={icon} tone={tone} />
      <span className="grow"><b>{title}</b><small>{desc}</small></span>
    </button>
  );
}

const SAMPLES = [["dialogue", "listen", 5], ["atlas", "mindmap", 4], ["commons", "terms", 2]] as const;

/** A newer version from the teacher, offered on the chapter's own page too: the email about it leads here. */
function NewVersion({ row, chapter }: Published) {
  const item = useChapterItem(row, chapter);
  if (!item.update) return null;
  return (
    <>
      <InstallNotes item={item} />
      <button type="button" className="btn on-sea" disabled={!!item.prog || !item.app.online} onClick={item.install}>{t("install.update")}</button>
    </>
  );
}

/** A chapter's start page: what to do next, the four steps, and every other way to learn. */
export function Learn({ onAbout, onTips }: { onAbout: () => void; onTips: () => void }) {
  const { data, tab, setTab, tool, openTool, closeTool, setLanguage } = useChapter();
  const compact = useSizeClass() === "compact";
  const [picking, setPicking] = useState(false);
  const [menu, setMenu] = useState(false);
  const [later, setLater] = useState(false);
  const app = useApp();
  const view: PanelTool | null = tool && tool !== "map" && tool !== "teacher" && tool !== "pages" ? tool : null;
  const refs = useRef<Record<string, HTMLButtonElement | null>>({});
  const last = useRef<StudyTool | null>(null);
  // Returning from a tool (Back button, the close button or the map's exit) puts focus back on what opened it.
  useEffect(() => {
    if (tool) last.current = tool;
    else if (last.current) {
      const id = last.current;
      last.current = null;
      // Not from under the tips of a first visit: focus stays in them, so Escape still closes them.
      window.setTimeout(() => { if (!document.querySelector(".scrim")) refs.current[id]?.focus(); }, 0);
    }
  }, [tool]);
  const chapterId = data.pack.chapterId;
  const listed = published(app.classes).find((p) => p.row.classCode === data.classCode && p.chapter.chapterId === chapterId);
  const progress = useLive(() => db.progress.get(chapterId), [chapterId], undefined);
  const answers = useLive(() => db.answers.where("chapterId").equals(chapterId).toArray(), [chapterId], []);

  if (view) {
    return (
      <div className="study-view">
        {!compact && !FRAMED.includes(view) && (
          <div className="tool-head">
            <button type="button" className="icon-btn ghost" onClick={closeTool} aria-label={t("study.back")}><Icon name="back" /></button>
            <h2>{toolTitle(view)}</h2>
          </div>
        )}
        {VIEWS[view].node}
      </div>
    );
  }

  const open = (id: StudyTool) => () => openTool(id);
  const path = chapterSteps(data.content, data.study, data.mindmap, progress);
  const openStep = (id: StepId) => (id === "read" ? navigate(chapterPath(chapterId, "read", { p: progress?.lastParagraph })) : openTool(id));
  const next = path.steps.find((x) => x.id === path.next);
  const { resume } = path;
  const going = next?.id === "read" && next.count > 0;
  const words = progress?.savedWords.length ?? 0;
  const lang = data.content.targetLanguage;
  const more = <button type="button" className="icon-btn ghost" onClick={() => setMenu(true)} aria-label={t("read.more")}><Icon name="more" /></button>;
  const H = compact ? "h2" : "h3";
  return (
    <div className="learn scene-page">
      <ChapterScene chapterId={chapterId} classCode={data.classCode} title={data.content.title.target} lang={lang} bar={compact && tab === "study" && !tool} actions={more} as={compact ? "h1" : "h3"} sea={
        <>
          <div className="sea-head">
            <p className="sc-title">
              <small>{t(resume ? "learn.stopped" : next ? "learn.next_step" : "learn.all_done")}</small>
              <b>{resume ? `${t(`step.${resume.id}`)}, ${nextDetail(path)}` : next ? t(`step.${next.id}`) : t("learn.well_done")}</b>
            </p>
            {!compact && more}
          </div>
          <button type="button" className="btn glow wide" onClick={() => (resume ? openStep(resume.id) : next ? openStep(next.id) : navigate("/review"))}>
            <span>{t(resume || going ? "learn.continue" : next ? "learn.start" : "learn.daily")}{!resume && next && <small>{nextDetail(path)}</small>}</span>
            <Icon name="arrow" />
          </button>
          {listed && <NewVersion {...listed} />}
        </>
      } />
      <div className="page">
        <section aria-labelledby="path-h">
          <div className="head"><H id="path-h">{t("learn.path")}</H><span>{t("learn.done_count", { n: path.steps.filter((x) => x.done).length, total: path.steps.length })}</span></div>
          <ChapterPath state={path} refs={refs} onOpen={openStep} />
        </section>
        <section aria-labelledby="more-h">
          <div className="head"><H id="more-h">{t("learn.more")}</H></div>
          <div className="tiles">
            <Tile id="voice" icon="listen" tone={5} refs={refs} title={t("tile.listen")} desc={t("tile.voice.desc")} onOpen={open("voice")} />
            <Tile id="glossary" icon="terms" tone={4} refs={refs} title={t("tile.terms")} desc={t(words ? "tile.words_saved" : "tile.words", { n: data.glossary.terms.length, saved: words })} onOpen={open("glossary")} />
            <Tile id="summary" icon="summary" tone={1} refs={refs} title={t("tile.summary")} desc={t("tile.summary.desc")} onOpen={open("summary")} />
            {(data.classLanguage !== "en" || data.languages.length > 1) && <Tile id="language" icon="globe" tone={3} refs={refs} title={t("tile.language")} desc={languageName(data.language)} onOpen={() => setPicking(true)} />}
            {data.content.pages && <Tile id="pages" icon="file" tone={6} wide refs={refs} title={t("tile.pages")} desc={t("tile.pages.desc", { n: data.content.pages.length })} onOpen={open("pages")} />}
            {lang !== "en" && <Tile id="ladder" icon="ladder" tone={2} wide refs={refs} title={t("tile.ladder")} desc={app.profile.prefs.ladder ? t("ladder.l", { n: app.profile.prefs.ladder }) : t("ladder.off")} onOpen={open("ladder")} />}
          </div>
        </section>
        {answers.length > 0 && (
          <div className="list"><Row icon="star" tone={3} title={t("saved.answers", { n: answers.length })} sub={`“${answers[answers.length - 1].question}”`} onClick={() => setTab("ask")} /></div>
        )}
        <div className="list quiet">
          <button type="button" className="item" aria-expanded={later} onClick={() => setLater(!later)}>
            <span className="grow"><b>{t("learn.samples")}</b><small>{t("learn.samples_note")}</small></span>
            <span className="turn"><Icon name="down" /></span>
          </button>
          {later && SAMPLES.map(([id, icon, tone]) => (
            <button key={id} type="button" className="item" data-tile={id} ref={(el) => { refs.current[id] = el; }} onClick={open(id)}>
              <Tone icon={icon} tone={tone} />
              <span className="grow"><b>{t(`tile.${id}`)}</b><small>{t(`tile.${id}.desc`)}</small></span>
              <Icon name="chevron-right" size={20} />
            </button>
          ))}
        </div>
      </div>
      {menu && (
        <Dialog sheet title={t("menu.title")} onClose={() => setMenu(false)}>
          <div className="list">
            <Row icon="help" title={t("chapter.how")} sub={t("tips.three")} onClick={() => { setMenu(false); onTips(); }} />
            <Row icon="info" tone={4} title={t("chapter.about")} onClick={() => { setMenu(false); onAbout(); }} />
          </div>
        </Dialog>
      )}
      {picking && (
        <LanguagePicker current={data.language} classLanguage={data.classLanguage} available={data.languages} onPick={setLanguage} onClose={() => setPicking(false)} />
      )}
    </div>
  );
}
