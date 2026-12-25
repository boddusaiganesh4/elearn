import { Icon } from "./Icon";
import { lazy, Suspense, useEffect, useRef, useState, type ReactNode } from "react";
import { LanguagePicker } from "./LanguagePicker";
import { languageName } from "../lib/chapterLanguage";
import { useAudio } from "../audio/AudioProvider";
import { buildQueue } from "../audio/queue";
import { db } from "../db/db";
import { chapterSteps, type StepId } from "../lib/path";
import { chapterPath, navigate } from "../state/router";
import { ChapterPath } from "./ChapterPath";
import { Crumbs, type Crumb } from "./PageHead";
import { chapterPlace, groupClasses } from "../lib/library";
import { groupName } from "../routes/library";
import { t } from "../i18n";
import { useApp } from "../state/app";
import { useChapter } from "../state/chapter";
import { useLive } from "../state/hooks";
import type { StudyTool } from "../state/router";

const Quiz = lazy(() => import("./study/Quiz"));
const Voice = lazy(() => import("./study/Voice"));
const Ladder = lazy(() => import("./study/Ladder"));
const Flashcards = lazy(() => import("./study/Cards").then((m) => ({ default: m.Flashcards })));
const Words = lazy(() => import("./study/Words"));
const Summary = lazy(() => import("./study/Summary"));
const Dialogue = lazy(() => import("./study/Previews").then((m) => ({ default: m.DialoguePreview })));
const Atlas = lazy(() => import("./study/Previews").then((m) => ({ default: m.AtlasPreview })));
const Commons = lazy(() => import("./study/Previews").then((m) => ({ default: m.CommonsPreview })));

/** These draw their own close button, progress and title. */
const FRAMED: StudyTool[] = ["cards", "quiz"];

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

const ICON: Record<string, string> = { language: "globe", map: "mindmap", cards: "flashcards", glossary: "terms", pages: "chapter" };

function Tile({ id, title, desc, onOpen, refs }: { id: string; title: string; desc: string; onOpen: () => void; refs: React.MutableRefObject<Record<string, HTMLButtonElement | null>> }) {
  return (
    <button type="button" className="tile" data-tile={id} ref={(el) => { refs.current[id] = el; }} onClick={onOpen}>
      <span className="tile-icon"><Icon name={ICON[id] ?? id} /></span>
      <span className="tile-title">{title}</span>
      <span className="tile-desc">{desc}</span>
    </button>
  );
}

/** A chapter's start page: what to do next, the four steps, and every other way to learn. */
export function Learn({ onAbout, onTips }: { onAbout: () => void; onTips: () => void }) {
  const { data, level, tool, openTool, closeTool, setLanguage } = useChapter();
  const [picking, setPicking] = useState(false);
  const app = useApp();
  const audio = useAudio();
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
  const progress = useLive(() => db.progress.get(chapterId), [chapterId], undefined);
  const answers = useLive(() => db.answers.where("chapterId").equals(chapterId).toArray(), [chapterId], []);

  if (view) {
    return (
      <div className="study-view">
        {!FRAMED.includes(view) && (
          <>
            <button type="button" className="btn ghost back" onClick={closeTool}>
              ← {t("study.back")}
            </button>
            <h2 className="view-title">{t(VIEWS[view].title)}</h2>
          </>
        )}
        <Suspense fallback={<p role="status">{t("common.loading")}</p>}>{VIEWS[view].node}</Suspense>
      </div>
    );
  }

  const open = (id: StudyTool) => () => openTool(id);
  const path = chapterSteps(data.content, data.study, data.mindmap, progress);
  const openStep = (id: StepId) => (id === "read" ? navigate(chapterPath(chapterId, "read", { p: progress?.lastParagraph })) : openTool(id));
  const next = path.steps.find((x) => x.id === path.next);
  const eyebrow = path.resume ? t("learn.continue_where") : next ? t("learn.next") : t("learn.all_done");
  const headline = path.resume
    ? `${t(`step.${path.resume.id}`)} · ${t(path.resume.id === "cards" ? "step.card_at" : "step.question_at", { n: path.resume.at + 1, total: path.resume.total })}`
    : next
      ? `${t(`step.${next.id}`)}${next.id === "map" ? "" : ` · ${t(`learn.size.${next.id}`, { n: next.total })}`}`
      : t("learn.well_done");
  const saved = progress?.savedWords ?? [];
  // Where this chapter sits in the library: class, subject and its number. An imported file has no class.
  const row = app.classes.find((c) => c.classCode === data.classCode && c.index.chapters.some((x) => x.chapterId === chapterId));
  const crumbs: Crumb[] = [];
  if (row) {
    const group = groupClasses(app.classes).find((g) => g.classes.some((c) => c.classCode === row.classCode))!;
    const place = chapterPlace(row.index, chapterId);
    crumbs.push(
      { label: groupName(group), to: `/subjects/${group.key}` },
      { label: row.index.subject, to: `/subject/${row.classCode}` },
      { label: t("crumbs.chapter_n", { n: place.number }), to: place.book ? `/book/${row.classCode}/${place.book.id}` : `/subject/${row.classCode}` },
    );
  }
  return (
    <div className="learn">
      {crumbs.length > 0 && <Crumbs items={crumbs} />}
      <div className="learn-hero">
        <p className="learn-eyebrow">{eyebrow}</p>
        <p className="learn-headline">{headline}</p>
        <button type="button" className="btn" onClick={() => (path.resume ? openStep(path.resume.id) : next ? openStep(next.id) : navigate("/review"))}>
          {t(path.resume ? "learn.continue" : next ? "learn.start" : "learn.daily")}
        </button>
      </div>
      <section aria-labelledby="path-h">
        <h3 id="path-h" className="learn-h">{t("learn.path")}</h3>
        <ChapterPath state={path} refs={refs} onOpen={openStep} />
      </section>
      <section aria-labelledby="more-h">
        <h3 id="more-h" className="learn-h">{t("learn.more")}</h3>
        <div className="tiles">
          {data.content.pages && <Tile id="pages" refs={refs} title={t("tile.pages")} desc={t("tile.pages.desc", { n: data.content.pages.length })} onOpen={open("pages")} />}
          <Tile id="listen" refs={refs} title={t("tile.listen")} desc={t(data.pack.audioReady && data.audio ? "tile.listen.pack" : "tile.listen.voice")} onOpen={() => audio.play(buildQueue(data, level), 0)} />
          <Tile id="voice" refs={refs} title={t("tile.voice")} desc={t("tile.voice.desc")} onOpen={open("voice")} />
          <Tile id="glossary" refs={refs} title={t("tile.terms")} desc={`${t("tile.items", { n: data.glossary.terms.length })} · ${t("saved.words", { n: saved.length })}`} onOpen={open("glossary")} />
          <Tile id="summary" refs={refs} title={t("tile.summary")} desc={t("tile.summary.desc")} onOpen={open("summary")} />
          {data.classLanguage !== "en" && <Tile id="language" refs={refs} title={t("language.title")} desc={languageName(data.content.targetLanguage)} onOpen={() => setPicking(true)} />}
          {data.content.targetLanguage !== "en" && <Tile id="ladder" refs={refs} title={t("tile.ladder")} desc={app.profile.prefs.ladder ? t("ladder.l", { n: app.profile.prefs.ladder }) : t("ladder.off")} onOpen={open("ladder")} />}
        </div>
      </section>
      <details className="learn-samples">
        <summary>{t("learn.samples")}</summary>
        <p className="muted small">{t("learn.samples_note")}</p>
        <div className="tiles">
          <Tile id="dialogue" refs={refs} title={t("tile.dialogue")} desc={t("tile.dialogue.desc")} onOpen={open("dialogue")} />
          <Tile id="atlas" refs={refs} title={t("tile.atlas")} desc={t("tile.atlas.desc")} onOpen={open("atlas")} />
          <Tile id="commons" refs={refs} title={t("tile.commons")} desc={t("tile.commons.desc")} onOpen={open("commons")} />
        </div>
      </details>
      {(saved.length > 0 || answers.length > 0) && (
        <section aria-labelledby="saved-h" className="shelf">
          <h3 id="saved-h" className="learn-h">{t("study.saved")}</h3>
          {saved.length > 0 && <p lang={data.content.targetLanguage}>{saved.map((id) => data.terms.get(id)?.localized ?? id).join(", ")}</p>}
          {answers.length > 0 && <p className="muted small">{t("saved.answers", { n: answers.length })}</p>}
          {answers.slice(-3).map((a) => (
            <p key={a.answerId} className="muted small" lang={data.content.targetLanguage}>
              “{a.question}”
            </p>
          ))}
        </section>
      )}
      <p className="learn-links">
        <button type="button" className="link-btn" onClick={onTips}>{t("chapter.how")}</button>
        <button type="button" className="link-btn" onClick={onAbout}>{t("chapter.about")}</button>
      </p>
      {picking && (
        <LanguagePicker current={data.language} classLanguage={data.classLanguage} english={data.hasEnglish} onPick={setLanguage} onClose={() => setPicking(false)} />
      )}
    </div>
  );
}
