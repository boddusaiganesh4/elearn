/** The bell and what it opens: the teacher's unread replies, and the subjects and chapters added since. */
import { useState, type CSSProperties } from "react";
import type { ClassRow, ReplyRow } from "../db/db";
import { t, subjectName } from "../i18n";
import { chapterPlace, type Published, titleOf } from "../lib/library";
import { chapterArt } from "../lib/look";
import { useApp } from "../state/app";
import { go } from "../state/hooks";
import { useNewThings } from "../state/notices";
import { useReplies } from "../state/replies";
import { chapterPath } from "../state/router";
import { Avatar } from "./Avatar";
import { closeSheet, Dialog } from "./Dialog";
import { Icon } from "./Icon";
import { Thumb } from "./Scene";

export const drawingOf = (p: Published) => chapterArt(p.row.index.subject, p.chapter.title, chapterPlace(p.row.index, p.chapter.chapterId).number - 1);

export function NewChapterRow({ p, onOpen, share }: { p: Published; onOpen: () => void; /** The drawing travels to the chapter's page. */ share?: boolean }) {
  return (
    <button type="button" className="item" onClick={onOpen}>
      <Thumb subject={p.row.index.subject} name={drawingOf(p)} share={share ? `ch-${p.chapter.chapterId}` : undefined} />
      <span className="grow"><b>{titleOf(p.chapter)}</b><small>{p.row.index.teacherName ? t("today.new_from", { name: p.row.index.teacherName }) : t("today.new_chapter")}</small></span>
      <span className="badge new">{t("chapter.new")}</span>
    </button>
  );
}

export function ReplyItem({ reply, text, onOpen }: { reply: ReplyRow; text?: string; onOpen: () => void }) {
  const app = useApp();
  const teacher = app.classes.find((c) => c.classCode === reply.classCode)?.index.teacherName;
  return (
    <button type="button" className="item" onClick={onOpen}>
      <Avatar name={teacher} />
      <span className="grow"><b>{teacher ? t("today.replied", { name: teacher }) : t("today.reply_tile")}</b><small className="two">{text ?? reply.text}</small></span>
      <Icon name="chevron-right" size={20} />
    </button>
  );
}

function NewSubjectRow({ row, onOpen }: { row: ClassRow; onOpen: () => void }) {
  const { subject, teacherName } = row.index;
  return (
    <button type="button" className="item" onClick={onOpen}>
      <Thumb subject={subject} />
      <span className="grow"><b>{subjectName(subject)}</b><small>{teacherName ? t("notes.subject_from", { name: teacherName }) : t("notes.subject")}</small></span>
      <span className="badge new">{t("chapter.new")}</span>
    </button>
  );
}

interface News {
  replies: ReturnType<typeof useReplies>;
  things: ReturnType<typeof useNewThings>;
}

function List({ replies, things, at, onClose }: News & { at: CSSProperties; onClose: () => void }) {
  // The panel leaves first, so Back from the page it opens returns to where the bell was pressed.
  const open = (to: string) => closeSheet(onClose, () => go(to));
  return (
    <Dialog pop={at} title={t("notes.title")} onClose={onClose}>
      {!replies.list.length && !things.subjects.length && !things.chapters.length ? <p className="list-note">{t("notes.empty")}</p> : (
        <ul className="list notes">
          {replies.list.map((r) => <li key={r.eventId}><ReplyItem reply={r} onOpen={() => open(replies.at(r))} /></li>)}
          {things.subjects.map((row) => <li key={row.classCode}><NewSubjectRow row={row} onOpen={() => open(`/subject/${row.classCode}`)} /></li>)}
          {things.chapters.map((p) => <li key={`${p.row.classCode}/${p.chapter.chapterId}`}><NewChapterRow p={p} onOpen={() => open(chapterPath(p.chapter.chapterId))} /></li>)}
        </ul>
      )}
    </Dialog>
  );
}

/** Where the panel hangs: just under the bell, pointing at its middle. */
function under(bell: HTMLElement): CSSProperties {
  const box = bell.getBoundingClientRect();
  const end = Math.max(8, window.innerWidth - box.right);
  return { "--pop-top": `${box.bottom + 8}px`, "--pop-end": `${end}px`, "--pop-point": `${window.innerWidth - (box.left + box.width / 2) - end}px` } as CSSProperties;
}

/** The number on the bell counts what is new. */
export function Bell({ size }: { size?: number }) {
  const replies = useReplies();
  const things = useNewThings();
  const [at, setAt] = useState<CSSProperties>();
  const n = replies.unseen + things.subjects.length + things.chapters.length;
  return (
    <>
      <button type="button" className="icon-btn ghost bell" aria-haspopup="dialog" aria-expanded={!!at} onClick={(e) => setAt(under(e.currentTarget))} aria-label={n ? t("notes.title_new", { n }) : t("notes.title")}>
        <Icon name="bell" size={size} />
        {n > 0 && <span className="bell-dot" aria-hidden="true">{n}</span>}
      </button>
      {at && <List replies={replies} things={things} at={at} onClose={() => setAt(undefined)} />}
    </>
  );
}
