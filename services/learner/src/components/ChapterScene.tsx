/** The top of a chapter's page, on the phone or not: its drawing, its title, the way to its subject, and what to do now in the sea. */
import type { ReactNode } from "react";
import { t, subjectName } from "../i18n";
import { chapterPlace, coverIn, published, subjectPath, titleOf } from "../lib/library";
import { useApp } from "../state/app";
import { stepTo } from "../state/router";
import { Icon } from "./Icon";
import { OverBar } from "./OverBar";
import { Scene } from "./Scene";

export function ChapterScene({ chapterId, classCode, title, lang, bar, actions, sea, as: Title = "h1" }: {
  chapterId: string;
  /** Leave out while the chapter is still being read from the phone. */
  classCode?: string;
  /** In the language the chapter is read in. Without it, the title in the class. */
  title?: string;
  lang?: string;
  /** The bar over the scene, on a phone. */
  bar?: boolean;
  actions?: ReactNode;
  sea: ReactNode;
  as?: "h1" | "h3";
}) {
  // An imported file belongs to no class: it has no subject and no number.
  const { classes } = useApp();
  const cover = coverIn(classes, chapterId, classCode);
  const at = published(classes).find((p) => p.chapter.chapterId === chapterId && (!classCode || p.row.classCode === classCode));
  const subject = at?.row.index.subject ?? "";
  const n = at ? chapterPlace(at.row.index, chapterId).number : 1;
  const name = title ?? (at ? titleOf(at.chapter) : "");
  return (
    <>
      {bar && <OverBar subject={subject} cover={cover} title={name}>{actions}</OverBar>}
      <Scene subject={subject} cover={cover} share={`ch-${chapterId}`} className="hero" sea={sea}>
        <Title lang={lang}>{name}</Title>
        {at && <button type="button" className="up" onClick={() => stepTo(subjectPath(at.row.index, chapterId))}>{t("progress.place", { subject: subjectName(subject), n })}<Icon name="chevron-right" size={16} /></button>}
      </Scene>
    </>
  );
}
