/** Every subject of a class (a grade and section). A student in more than one class picks the class at the top. */
import { MainHead } from "../components/PageHead";
import { Thumb } from "../components/Scene";
import { db } from "../db/db";
import { t } from "../i18n";
import { groupClasses } from "../lib/library";
import { useApp } from "../state/app";
import { go, navigate, useLive } from "../state/hooks";
import { countOf, groupName } from "./library";

export function Subjects({ classKey }: { classKey?: string }) {
  const app = useApp();
  const opened = useLive(async () => new Set((await db.progress.toArray()).filter((p) => p.opened).map((p) => p.chapterId)), [], new Set<string>());
  const groups = groupClasses(app.classes);
  const group = classKey ? groups.find((g) => g.key === classKey) : groups[0];
  return (
    <div className="pad library">
      <MainHead title={t("nav.subjects")} />
      {(groups.length > 1 || (group && classKey)) && (
        <div role="group" aria-label={t("home.my_classes")} className="chips class-pick">
          {groups.map((g) => (
            <button key={g.key} type="button" className="chip" aria-pressed={g === group} onClick={() => navigate(`/subjects/${g.key}`, { replace: true })}>{groupName(g)}</button>
          ))}
        </div>
      )}
      {!group && classKey && <p className="card">{t("class.missing")}</p>}
      {group && (
        <ul className="subject-grid">
          {group.classes.map((c) => (
            <li key={c.classCode}>
              <button type="button" className="subject-tile" onClick={() => go(`/subject/${c.classCode}`)}>
                <Thumb subject={c.index.subject} share={c.classCode} big />
                {c.index.chapters.some((ch) => ch.announce && !opened.has(ch.chapterId)) && <span className="badge info">{t("chapter.new")}</span>}
                <strong>{c.index.subject}</strong>
                {c.index.teacherName && <span className="muted small">{c.index.teacherName}</span>}
                <span className="small">{countOf(c.index.chapters.length, "class.one_chapter", "class.n_chapters", "class.no_chapters")}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
