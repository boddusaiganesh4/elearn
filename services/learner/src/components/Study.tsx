import { Icon } from "./Icon";
import { lazy, Suspense, useEffect, useRef, type ReactNode } from "react";
import { useAudio } from "../audio/AudioProvider";
import { buildQueue } from "../audio/queue";
import { db } from "../db/db";
import { t } from "../i18n";
import { useApp } from "../state/app";
import { useChapter } from "../state/chapter";
import { useLive } from "../state/hooks";
import type { StudyTool } from "../state/router";

const Quiz = lazy(() => import("./study/Quiz"));
const Voice = lazy(() => import("./study/Voice"));
const Ladder = lazy(() => import("./study/Ladder"));
const Flashcards = lazy(() => import("./study/Cards").then((m) => ({ default: m.Flashcards })));
const KeyTerms = lazy(() => import("./study/Cards").then((m) => ({ default: m.KeyTerms })));
const Summary = lazy(() => import("./study/Cards").then((m) => ({ default: m.Summary })));
const Dialogue = lazy(() => import("./study/Previews").then((m) => ({ default: m.DialoguePreview })));
const Atlas = lazy(() => import("./study/Previews").then((m) => ({ default: m.AtlasPreview })));
const Commons = lazy(() => import("./study/Previews").then((m) => ({ default: m.CommonsPreview })));

type PanelTool = Exclude<StudyTool, "map">;

const VIEWS: Record<PanelTool, { title: string; node: ReactNode }> = {
  cards: { title: "tile.flashcards", node: <Flashcards /> },
  quiz: { title: "tile.quiz", node: <Quiz /> },
  glossary: { title: "tile.terms", node: <KeyTerms /> },
  summary: { title: "tile.summary", node: <Summary /> },
  voice: { title: "tile.voice", node: <Voice /> },
  ladder: { title: "tile.ladder", node: <Ladder /> },
  dialogue: { title: "tile.dialogue", node: <Dialogue /> },
  atlas: { title: "tile.atlas", node: <Atlas /> },
  commons: { title: "tile.commons", node: <Commons /> },
};

const ICON: Record<string, string> = { map: "mindmap", cards: "flashcards", glossary: "terms" };

function Tile({ id, title, desc, chip, onOpen, refs }: { id: string; title: string; desc: string; chip?: string; onOpen: () => void; refs: React.MutableRefObject<Record<string, HTMLButtonElement | null>> }) {
  return (
    <button type="button" className="tile" data-tile={id} ref={(el) => { refs.current[id] = el; }} onClick={onOpen}>
      <span className="tile-icon"><Icon name={ICON[id] ?? id} /></span>
      <span className="tile-title">{title}</span>
      <span className="tile-desc">{desc}</span>
      {chip && <span className="chip static">{chip}</span>}
    </button>
  );
}

export function Study() {
  const { data, level, tool, openTool, closeTool } = useChapter();
  const app = useApp();
  const audio = useAudio();
  const view: PanelTool | null = tool && tool !== "map" ? tool : null;
  const refs = useRef<Record<string, HTMLButtonElement | null>>({});
  const last = useRef<StudyTool | null>(null);
  // Returning from a tool (Back button, "Back to tools" or the map's exit) puts focus back on the tile that opened it.
  useEffect(() => {
    if (tool) last.current = tool;
    else if (last.current) {
      const id = last.current;
      last.current = null;
      window.setTimeout(() => refs.current[id]?.focus(), 0);
    }
  }, [tool]);
  const progress = useLive(() => db.progress.get(data.pack.chapterId), [data.pack.chapterId], undefined);
  const answers = useLive(() => db.answers.where("chapterId").equals(data.pack.chapterId).toArray(), [data.pack.chapterId], []);
  const again = Object.values(progress?.flashRatings ?? {}).filter((r) => r === "again").length;
  const results = progress?.quizResults ?? [];
  const right = new Set(results.filter((r) => r.correct).map((r) => r.quizId)).size;
  const pack = data.pack;
  const audioChip = pack.audioReady ? t("tile.listen.pack") : t("tile.listen.voice");

  if (view) {
    return (
      <div className="study-view">
        <button type="button" className="btn ghost back" onClick={closeTool}>
          ← {t("study.back")}
        </button>
        <h2 className="view-title">{t(VIEWS[view].title)}</h2>
        <Suspense fallback={<p role="status">{t("common.loading")}</p>}>{VIEWS[view].node}</Suspense>
      </div>
    );
  }

  const open = (id: StudyTool) => () => openTool(id);
  return (
    <div className="study">
      <div className="tiles">
        <Tile id="listen" refs={refs} title={t("tile.listen")} desc={t("tile.listen.desc")} chip={audioChip} onOpen={() => audio.play(buildQueue(data, level), 0)} />
        <Tile id="voice" refs={refs} title={t("tile.voice")} desc={t("tile.voice.desc")} onOpen={open("voice")} />
        <Tile id="map" refs={refs} title={t("tile.mindmap")} desc={t("tile.mindmap.desc")} chip={t("tile.items", { n: data.mindmap.nodes.length })} onOpen={open("map")} />
        <Tile id="cards" refs={refs} title={t("tile.flashcards")} desc={t("tile.flashcards.desc")} chip={again ? t("tile.again", { n: again }) : t("tile.items", { n: data.study.flashcards.length })} onOpen={open("cards")} />
        <Tile id="quiz" refs={refs} title={t("tile.quiz")} desc={t("tile.quiz.desc")} chip={t("tile.score", { right, total: data.study.quiz.length })} onOpen={open("quiz")} />
        <Tile id="glossary" refs={refs} title={t("tile.terms")} desc={t("tile.terms.desc")} chip={t("tile.items", { n: data.glossary.terms.length })} onOpen={open("glossary")} />
        <Tile id="summary" refs={refs} title={t("tile.summary")} desc={t("tile.summary.desc")} onOpen={open("summary")} />
        <Tile id="ladder" refs={refs} title={t("tile.ladder")} desc={t("tile.ladder.desc")} chip={t("ladder.l", { n: app.profile.prefs.ladder })} onOpen={open("ladder")} />
      </div>
      <section aria-labelledby="soon-h" className="shelf">
        <h3 id="soon-h">{t("study.soon")}</h3>
        <div className="tiles">
          <Tile id="dialogue" refs={refs} title={t("tile.dialogue")} desc={t("tile.dialogue.desc")} chip={t("preview.chip")} onOpen={open("dialogue")} />
          <Tile id="atlas" refs={refs} title={t("tile.atlas")} desc={t("tile.atlas.desc")} chip={t("preview.chip")} onOpen={open("atlas")} />
          <Tile id="commons" refs={refs} title={t("tile.commons")} desc={t("tile.commons.desc")} chip={t("preview.chip")} onOpen={open("commons")} />
        </div>
      </section>
      <section aria-labelledby="saved-h" className="shelf">
        <h3 id="saved-h">{t("study.saved")}</h3>
        <ul className="saved">
          <li>{t("saved.quiz", { right, total: data.study.quiz.length })}</li>
          <li>
            {t("saved.words", { n: progress?.savedWords.length ?? 0 })}
            {(progress?.savedWords.length ?? 0) > 0 && (
              <span lang={data.content.targetLanguage}>
                {": "}
                {progress?.savedWords.map((id) => data.terms.get(id)?.localized ?? id).join(", ")}
              </span>
            )}
          </li>
          <li>{t("saved.answers", { n: answers.length })}</li>
        </ul>
        {answers.slice(-3).map((a) => (
          <p key={a.answerId} className="muted small" lang={data.content.targetLanguage}>
            “{a.question}”
          </p>
        ))}
      </section>
    </div>
  );
}
