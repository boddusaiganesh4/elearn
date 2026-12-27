/** A chapter in a subject's list. A tap opens its page, where it can also be downloaded. */
import type { ClassRow } from "../db/db";
import { t } from "../i18n";
import { formatBytes } from "../lib/crypto";
import { chapterArt, lookStyle } from "../lib/look";
import type { ClassChapter } from "../lib/types";
import { useApp } from "../state/app";
import { useChapterItem } from "../state/chapterItem";
import { go } from "../state/hooks";
import { chapterPath } from "../state/router";
import { Icon } from "./Icon";
import { Thumb } from "./Scene";
import { titleOf } from "../lib/library";

interface Line {
  row: ClassRow;
  chapter: ClassChapter;
  number: number;
}

/** A chapter to study: a card in the subject's colours. */
export function LiveRow({ row, chapter, number }: Line) {
  const { app, pack, path, sizes, update, prog, isNew, learn, title, titleLang } = useChapterItem(row, chapter);
  const done = path?.steps.filter((s) => s.done).length ?? 0;
  const total = path?.steps.length ?? 0;
  const state = prog && prog !== "audio" ? t("book.downloading")
    : !pack ? (app.online ? t("book.get", { size: formatBytes(sizes ? sizes.core : chapter.clientBytes) }) : t("install.need_online"))
    : done ? t("book.steps", { n: done, total }) : t("book.here");
  return (
    <li>
      <button type="button" className="chapter look" style={lookStyle(row.index.subject)} data-grow onClick={learn}>
        <Thumb subject={row.index.subject} name={chapterArt(row.index.subject, chapter.title, number - 1)} share={`ch-${chapter.chapterId}`} />
        <span className="grow">
          <small className="nr">{t("crumbs.chapter_n", { n: number })} {isNew && <span className="badge new">{t("chapter.new")}</span>}{update && <span className="badge warn">{t("chapter.update_chip")}</span>}</small>
          <b lang={titleLang}>{title}</b>
          <small className="st">{state}</small>
          {done > 0 && <span className="bar" aria-hidden="true"><span style={{ width: `${(done / total) * 100}%` }} /></span>}
        </span>
        <span className="end"><Icon name={pack ? "chevron-right" : "download"} /></span>
      </button>
    </li>
  );
}

/** A finished chapter: one quiet line. */
export function DoneRow({ row, chapter, number }: Line) {
  const update = useApp().updates[chapter.chapterId];
  return (
    <li>
      <button type="button" className="item" onClick={() => go(chapterPath(chapter.chapterId))}>
        <Thumb subject={row.index.subject} name={chapterArt(row.index.subject, chapter.title, number - 1)} share={`ch-${chapter.chapterId}`} />
        <span className="grow"><b>{titleOf(chapter)}</b><small>{t("crumbs.chapter_n", { n: number })}{update && <> · {t("chapter.update_chip")}</>}</small></span>
        <span className="mark ok"><Icon name="check" size={18} /></span>
      </button>
    </li>
  );
}
