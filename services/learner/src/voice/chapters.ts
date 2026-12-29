import type { PackRow } from "../db/db";
import { bookLines, looseChapters, packFor, titleOf } from "../lib/library";
import type { ClassIndex } from "../lib/types";
import { coverFor, waitingArt } from "@design/covers";
import type { VoiceChapter } from "./host";
import { hasLesson } from "./lesson";

/**
 * The chapters of a subject in the order of its books, then the ones that are in no book. All of them are shown; the ones
 * without an audio lesson, published or not, are "coming soon".
 */
export function chaptersOf(index: ClassIndex, packs: PackRow[]): VoiceChapter[] {
  const listed = (index.textbooks ?? []).flatMap((b) => bookLines(index, b).map((l) => ({ id: l.chapter?.chapterId ?? `soon ${b.id} ${l.number}`, n: l.number, title: l.title, c: l.chapter })));
  const loose = looseChapters(index).map((c, i) => ({ id: c.chapterId, n: listed.length + i + 1, title: c.title, c }));
  return [...listed, ...loose].map(({ id, n, title, c }, i) => {
    const pack = c && packFor(packs, index.classCode, id);
    const shown = c ? titleOf(c) : title;
    return { id, n, title: shown, also: shown === (c?.title ?? title) ? undefined : [c?.title ?? title], art: c ? coverFor(c.cover, index.subject, c.chapterId).art : waitingArt(index.subject, i), soon: !c?.audioLesson && !(pack && hasLesson(pack.manifest)) };
  });
}
