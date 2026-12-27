/** The page of a chapter that is not on the phone yet: what it is, how large it is, and the way to get it. */
import { ChapterNow } from "../components/ChapterNow";
import { Icon } from "../components/Icon";
import { ChapterScene } from "../components/ChapterScene";
import { t } from "../i18n";
import type { Published } from "../lib/library";
import { useChapterItem } from "../state/chapterItem";
import { titleOf } from "../lib/library";

const STEPS = [["read", "chapter"], ["map", "mindmap"], ["cards", "flashcards"], ["quiz", "quiz"]] as const;

export function ChapterGet({ at }: { at: Published }) {
  const item = useChapterItem(at.row, at.chapter);
  return (
    <div className="scene-page">
      <ChapterScene bar chapterId={at.chapter.chapterId} classCode={at.row.classCode} title={titleOf(at.chapter)} sea={
        <>
          <div className="sc-title"><small>{t("chapter.get_once")}</small><b>{t("chapter.get_then")}</b></div>
          <ChapterNow item={item} />
        </>
      } />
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
