/** One textbook: every chapter on its list, the ones not published yet shown locked. */
import type { CSSProperties } from "react";
import { ChapterRow, LockedRow } from "../components/ChapterRow";
import { Icon } from "../components/Icon";
import { PageHead } from "../components/PageHead";
import { t } from "../i18n";
import { classTone, subjectIcon } from "../lib/classTheme";
import { bookLines, groupClasses, looseChapters, OTHER_BOOK, packFor, type BookLine } from "../lib/library";
import { useApp } from "../state/app";
import { useFinished } from "../state/path";
import { groupName } from "./library";

export function TextbookPage({ classCode, bookId }: { classCode: string; bookId: string }) {
  const app = useApp();
  const row = app.classes.find((c) => c.classCode === classCode);
  const book = row?.index.textbooks?.find((b) => b.id === bookId);
  const chapters = row ? (book ? bookLines(row.index, book).flatMap((l) => l.chapter ?? []) : looseChapters(row.index)) : [];
  const finished = useFinished(chapters.flatMap((c) => packFor(app.packs, classCode, c.chapterId) ?? []));
  if (!row || (!book && bookId !== OTHER_BOOK)) return <div className="pad library"><PageHead title={t("class.missing")} crumbs={[{ label: t("nav.home"), to: "/" }]} /></div>;
  const group = groupClasses(app.classes).find((g) => g.classes.some((c) => c.classCode === classCode))!;
  const lines: BookLine[] = book ? bookLines(row.index, book) : looseChapters(row.index).map((c, i) => ({ number: i + 1, title: c.title, chapter: c }));
  return (
    <div className="pad library">
      <PageHead title={book?.title ?? t("subject.other")} crumbs={[{ label: t("nav.home"), to: "/" }, { label: groupName(group), to: `/class/${group.key}` }, { label: row.index.subject, to: `/subject/${classCode}` }]} />
      <div className="book-head" style={{ "--tone": classTone(row.index.grade) } as CSSProperties}>
        <span className="book-cover" aria-hidden="true"><Icon name={subjectIcon(row.index.subject)} size={28} /></span>
        <span className="textbook-text">
          <span className="muted small">{t("subject.added", { n: chapters.length, total: lines.length })}</span>
          <span className="bar" aria-hidden="true"><span style={{ width: `${lines.length ? (finished / lines.length) * 100 : 0}%` }} /></span>
          <span className="muted small">{t("subject.finished", { n: finished })}</span>
        </span>
      </div>
      {lines.length === 0 ? (
        <div className="card">
          <h2>{t("subject.empty")}</h2>
          <p className="muted">{t("subject.empty_help", { name: row.index.teacherName ?? t("subject.your_teacher") })}</p>
        </div>
      ) : (
        <ul className="book-list card">
          {lines.map((l) => (l.chapter
            ? <ChapterRow key={l.number} row={row} chapter={l.chapter} number={l.number} title={l.chapter.title} />
            : <LockedRow key={l.number} number={l.number} title={l.title} />))}
        </ul>
      )}
    </div>
  );
}
