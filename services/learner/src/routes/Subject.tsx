/** One subject of a class: its chapters. Several textbooks are a switch at the top, not another page. */
import { useState } from "react";
import { DoneRow, LiveRow } from "../components/ChapterRow";
import { Icon } from "../components/Icon";
import { OverBar } from "../components/OverBar";
import { Scene } from "../components/Scene";
import { t, subjectName } from "../i18n";
import { art } from "../lib/look";
import { booksOf, groupClasses, mainBook, packFor } from "../lib/library";
import { useApp } from "../state/app";
import { go, navigate } from "../state/hooks";
import { allDone, useSteps } from "../state/path";
import { chapterPath } from "../state/router";
import { groupName } from "./library";

export function SubjectPage({ classCode, bookId }: { classCode: string; bookId?: string }) {
  const app = useApp();
  const steps = useSteps(app.packs);
  const [later, setLater] = useState(false);
  const row = app.classes.find((c) => c.classCode === classCode);
  if (!row) {
    return (
      <div className="pad empty-state">
        <p>{t("class.missing")}</p>
        <button type="button" className="btn" onClick={() => go("/subjects")}>{t("nav.subjects")}</button>
      </div>
    );
  }
  const group = groupClasses(app.classes).find((g) => g.classes.some((c) => c.classCode === classCode))!;
  const { index } = row;
  const books = booksOf(index);
  const book = books.find((b) => b.id === bookId) ?? mainBook(books);
  const teacher = index.teacherName;
  // The chat opens from a downloaded chapter: a question always says which chapter it is about.
  const onPhone = index.chapters.find((c) => packFor(app.packs, classCode, c.chapterId));
  const message = () => onPhone && go(chapterPath(onPhone.chapterId, "teacher"));

  const there = book.lines.flatMap((l) => (l.chapter ? [{ number: l.number, chapter: l.chapter }] : []));
  const closed = book.lines.filter((l) => !l.chapter);
  const finished = there.filter((l) => packFor(app.packs, classCode, l.chapter.chapterId) && allDone(steps?.get(l.chapter.chapterId)));
  const now = there.filter((l) => !finished.includes(l));
  const nameOf = (title: string) => title || t("subject.other");
  return (
    <div className="scene-page subject-page">
      <OverBar subject={index.subject} title={subjectName(index.subject)}>
        {onPhone && <button type="button" className="icon-btn ghost" onClick={message} aria-label={teacher ? t("subject.message_to", { name: teacher }) : t("subject.message")}><Icon name="ask" /></button>}
      </OverBar>
      <Scene subject={index.subject} share={`sub-${classCode}`} className="hero">
        <h1>{subjectName(index.subject)}</h1>
        <p>{groupName(group)}{teacher && <><br />{teacher}</>}</p>
      </Scene>
      <div className="page">
        {books.length > 1 ? (
          <div role="group" aria-label={t("subject.textbooks")} className={books.length > 3 ? "chips" : "seg tabs-seg"}>
            {books.map((b) => (
              <button key={b.id} type="button" className={books.length > 3 ? "chip" : "seg-btn"} aria-pressed={b === book}
                onClick={() => navigate(b === mainBook(books) ? `/subject/${classCode}` : `/book/${classCode}/${b.id}`, { replace: true })}>{nameOf(b.title)}</button>
            ))}
          </div>
        ) : book.title && <p className="muted small book-name">{book.title}</p>}
        {!there.length && (
          <div className="none-yet">
            <span className="art" aria-hidden="true" dangerouslySetInnerHTML={{ __html: art("notes") }} />
            <h2>{t("subject.empty")}</h2>
            <p className="muted">{t("subject.empty_help", { name: teacher ?? t("subject.your_teacher") })}</p>
          </div>
        )}
        {now.length > 0 && (
          <section aria-labelledby="now-h">
            <div className="head"><h2 id="now-h">{t("subject.now")}</h2></div>
            <ul className="chapters">{now.map((l) => <LiveRow key={l.chapter.chapterId} row={row} {...l} />)}</ul>
          </section>
        )}
        {finished.length > 0 && (
          <section aria-labelledby="done-h">
            <div className="head"><h2 id="done-h">{t("subject.done_title")}</h2><span>{t("subject.done_count", { n: finished.length, total: there.length })}</span></div>
            <ul className="list">{finished.map((l) => <DoneRow key={l.chapter.chapterId} row={row} {...l} />)}</ul>
          </section>
        )}
        {closed.length > 0 && (
          <div className="list later">
            <button type="button" className="item" aria-expanded={later} onClick={() => setLater(!later)}>
              <span className="tile-ic quiet" aria-hidden="true"><Icon name="lock" /></span>
              <span className="grow"><b>{t(closed.length === 1 ? "subject.one_later" : "subject.n_later", { n: closed.length })}</b><small>{t("subject.later_help", { name: teacher ?? t("subject.your_teacher") })}</small></span>
              <span className="turn"><Icon name="down" size={20} /></span>
            </button>
            {later && <ul>{closed.map((l) => <li key={l.number} className="item waiting"><span className="num">{l.number}</span><span className="grow">{l.title}</span></li>)}</ul>}
          </div>
        )}
      </div>
    </div>
  );
}
