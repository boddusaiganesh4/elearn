/** The page of a chapter that is not on the phone yet: what it is, how large it is, and the way to get it. */
import { ChapterNow } from "../components/ChapterNow";
import { Icon } from "../components/Icon";
import { OverBar } from "../components/OverBar";
import { Scene } from "../components/Scene";
import { t } from "../i18n";
import { chapterPlace, subjectPath, type Published } from "../lib/library";
import { chapterArt } from "../lib/look";
import { useChapterItem } from "../state/chapterItem";
import { stepTo } from "../state/router";

const STEPS = [["read", "chapter"], ["map", "mindmap"], ["cards", "flashcards"], ["quiz", "quiz"]] as const;

export function ChapterGet({ at }: { at: Published }) {
  const item = useChapterItem(at.row, at.chapter);
  const { subject } = at.row.index;
  const { title, chapterId } = at.chapter;
  const { number } = chapterPlace(at.row.index, chapterId);
  return (
    <div className="scene-page">
      <OverBar subject={subject} title={title} />
      <Scene subject={subject} name={chapterArt(subject, title, number - 1)} share={`ch-${chapterId}`} className="hero" sea={
        <>
          <div className="sc-title"><small>{t("chapter.get_once")}</small><b>{t("chapter.get_then")}</b></div>
          <ChapterNow item={item} />
        </>
      }>
        <h1>{title}</h1>
        <button type="button" className="up" onClick={() => stepTo(subjectPath(at.row.index, chapterId))}>{t("progress.place", { subject, n: number })}<Icon name="chevron-right" size={16} /></button>
      </Scene>
      <div className="page">
        <section aria-labelledby="path-h">
          <div className="head"><h2 id="path-h">{t("chapter.inside")}</h2></div>
          <ul className="list">
            {STEPS.map(([id, icon]) => (
              <li key={id} className="item"><span className="tile-ic quiet" aria-hidden="true"><Icon name={icon} /></span><span className="grow"><b>{t(`step.${id}`)}</b><small>{t(`chapter.inside.${id}`)}</small></span></li>
            ))}
          </ul>
        </section>
      </div>
    </div>
  );
}
