/** A subject on Home and on Subjects: its colour, its drawing, and how far the student is. */
import type { ClassRow } from "../db/db";
import { t, subjectName } from "../i18n";
import { art, lookStyle, themeOf } from "../lib/look";
import { packFor } from "../lib/library";
import { useApp } from "../state/app";
import { go } from "../state/hooks";
import { allDone, type Steps } from "../state/path";

export function SubjectCard({ row, steps, fresh, full }: { row: ClassRow; steps: Steps | undefined; /** The teacher announced something here that is not opened yet. */ fresh?: boolean; full?: boolean }) {
  const app = useApp();
  const { subject, chapters } = row.index;
  const done = chapters.filter((c) => packFor(app.packs, row.classCode, c.chapterId) && allDone(steps?.get(c.chapterId))).length;
  return (
    <button type="button" className={`subject look${full ? " full" : ""}`} style={lookStyle(subject)} data-grow onClick={() => go(`/subject/${row.classCode}`)}>
      <span className="sub-art art" aria-hidden="true" data-share={`sub-${row.classCode}`} dangerouslySetInnerHTML={{ __html: art(themeOf(subject).art).replaceAll("v-globe", `globe-${row.classCode}`) }} />
      {fresh && <span className="badge new">{t("chapter.new")}</span>}
      <span className="sub-words">
        <b>{subjectName(subject)}</b>
        <small>{chapters.length ? t(chapters.length === 1 ? "subject.done_one" : "subject.done", { n: done, total: chapters.length }) : t("class.no_chapters")}</small>
        {chapters.length > 0 && <span className="bar" aria-hidden="true"><span style={{ width: `${(done / chapters.length) * 100}%` }} /></span>}
      </span>
    </button>
  );
}

/** Subjects with something to study come first; otherwise the order they already have. */
export const readyFirst = (rows: ClassRow[]): ClassRow[] => [...rows].sort((a, b) => Number(b.index.chapters.length > 0) - Number(a.index.chapters.length > 0));
