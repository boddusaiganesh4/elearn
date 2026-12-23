/** One subject of a class: its textbooks, or its chapters when the teacher has set up no textbook. */
import type { CSSProperties } from "react";
import { ChapterCard } from "../components/ChapterCard";
import { Icon } from "../components/Icon";
import { PageHead } from "../components/PageHead";
import { t } from "../i18n";
import { getLang } from "../i18n";
import { classTone, languageName, subjectIcon } from "../lib/classTheme";
import { bookLines, groupClasses, looseChapters, OTHER_BOOK, packFor, type BookLine } from "../lib/library";
import { useApp } from "../state/app";
import { go } from "../state/hooks";
import { chapterPath } from "../state/router";
import { useFinished } from "../state/path";
import { groupName } from "./library";

function BookRow({ classCode, id, title, lines, tone, icon }: { classCode: string; id: string; title: string; lines: BookLine[]; tone: string; icon: string }) {
  const app = useApp();
  const added = lines.filter((l) => l.chapter).length;
  const finished = useFinished(lines.flatMap((l) => (l.chapter ? packFor(app.packs, classCode, l.chapter.chapterId) ?? [] : [])));
  return (
    <li>
      <button type="button" className="textbook-row" style={{ "--tone": tone } as CSSProperties} onClick={() => go(`/book/${classCode}/${id}`)}>
        <span className="book-cover" aria-hidden="true"><Icon name={icon} size={28} /></span>
        <span className="textbook-text">
          <strong>{title}</strong>
          <span className="muted small">{t("subject.added", { n: added, total: lines.length })}</span>
          <span className="bar" aria-hidden="true"><span style={{ width: `${lines.length ? (finished / lines.length) * 100 : 0}%` }} /></span>
          <span className="muted small">{t("subject.finished", { n: finished })}</span>
        </span>
      </button>
    </li>
  );
}

export function SubjectPage({ classCode }: { classCode: string }) {
  const app = useApp();
  const row = app.classes.find((c) => c.classCode === classCode);
  if (!row) return <div className="pad library"><PageHead title={t("class.missing")} crumbs={[{ label: t("nav.home"), to: "/" }]} /></div>;
  const group = groupClasses(app.classes).find((g) => g.classes.some((c) => c.classCode === classCode))!;
  const { index } = row;
  const books = index.textbooks ?? [];
  const loose = looseChapters(index);
  const tone = classTone(index.grade);
  const icon = subjectIcon(index.subject);
  // The chat opens from a downloaded chapter: a question always says which chapter it is about.
  const downloaded = index.chapters.find((c) => packFor(app.packs, classCode, c.chapterId));
  const initials = index.teacherName?.split(/\s+/).map((w) => w[0]).slice(-2).join("").toUpperCase();
  const copyCode = () => void navigator.clipboard?.writeText(row.classCode).then(() => app.say(t("home.copied")), () => app.say(row.classCode));

  return (
    <div className="pad library">
      <PageHead title={index.subject} crumbs={[{ label: t("nav.home"), to: "/" }, { label: groupName(group), to: `/class/${group.key}` }]} />
      <p className="class-line">
        {[t("home.grade", { n: index.grade }), languageName(row.language, getLang())].filter(Boolean).join(" · ")}
      </p>
      {index.teacherName && (
        <div className="who-row">
          <span className="avatar" aria-hidden="true">{initials}</span>
          <span className="who-text">
            <strong>{index.teacherName}</strong>
            <span className="muted small">{t("subject.teaches", { subject: index.subject })}</span>
          </span>
          {downloaded && (
            <button type="button" className="btn ghost pill" onClick={() => go(chapterPath(downloaded.chapterId, "teacher"))}>
              <Icon name="ask" size={18} /> {t("subject.message")}
            </button>
          )}
        </div>
      )}
      <button type="button" className="code-pill" onClick={copyCode} aria-label={`${t("home.code")} ${row.classCode}. ${t("home.copy")}`}>
        {t("home.code_pill", { code: row.classCode })} <Icon name="copy" size={16} />
      </button>
      {books.length > 0 ? (
        <>
          <h2 className="section">{t("subject.textbooks")}</h2>
          <ul className="textbook-list">
            {books.map((b) => <BookRow key={b.id} classCode={classCode} id={b.id} title={b.title} lines={bookLines(index, b)} tone={tone} icon={icon} />)}
            {loose.length > 0 && (
              <BookRow classCode={classCode} id={OTHER_BOOK} title={t("subject.other")} lines={loose.map((c, i) => ({ number: i + 1, title: c.title, chapter: c }))} tone={tone} icon={icon} />
            )}
          </ul>
        </>
      ) : loose.length > 0 ? (
        <>
          <h2 className="section">{t("home.chapters")}</h2>
          <ul className="cards">
            {loose.map((c, i) => <li key={c.chapterId}><ChapterCard row={row} chapter={c} number={i + 1} /></li>)}
          </ul>
        </>
      ) : (
        <div className="card">
          <h2>{t("subject.empty")}</h2>
          <p className="muted">{t("subject.empty_help", { name: index.teacherName ?? t("subject.your_teacher") })}</p>
        </div>
      )}
    </div>
  );
}
