/** One class (a grade and section): its subjects. */
import type { CSSProperties } from "react";
import { PageHead } from "../components/PageHead";
import { Icon } from "../components/Icon";
import { db } from "../db/db";
import { t } from "../i18n";
import { classTone, subjectIcon } from "../lib/classTheme";
import { groupClasses } from "../lib/library";
import { useApp } from "../state/app";
import { go, useLive } from "../state/hooks";
import { countOf, groupName } from "./library";

export function ClassPage({ classKey }: { classKey: string }) {
  const app = useApp();
  const opened = useLive(async () => new Set((await db.progress.toArray()).filter((p) => p.opened).map((p) => p.chapterId)), [], new Set<string>());
  const group = groupClasses(app.classes).find((g) => g.key === classKey);
  if (!group) return <div className="pad library"><PageHead title={t("class.missing")} crumbs={[{ label: t("nav.home"), to: "/" }]} /></div>;
  return (
    <div className="pad library">
      <PageHead title={groupName(group)} crumbs={[{ label: t("nav.home"), to: "/" }]} />
      <h2 className="section">{t("class.subjects")}</h2>
      <ul className="subject-grid">
        {group.classes.map((c) => (
          <li key={c.classCode}>
            <button type="button" className="subject-tile" style={{ "--tone": classTone(c.index.grade) } as CSSProperties} onClick={() => go(`/subject/${c.classCode}`)}>
              <span className="class-icon" aria-hidden="true"><Icon name={subjectIcon(c.index.subject)} size={26} /></span>
              {c.index.chapters.some((ch) => ch.announce && !opened.has(ch.chapterId)) && <span className="badge info">{t("chapter.new")}</span>}
              <strong>{c.index.subject}</strong>
              {c.index.teacherName && <span className="muted small">{c.index.teacherName}</span>}
              <span className="small">{countOf(c.index.chapters.length, "class.one_chapter", "class.n_chapters", "class.no_chapters")}</span>
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}
