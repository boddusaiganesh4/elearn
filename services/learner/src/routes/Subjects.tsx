/** Every subject of a class (a grade and section). A student in more than one class picks the class at the top. */
import { Icon } from "../components/Icon";
import { MainHead } from "../components/PageHead";
import { readyFirst, SubjectCard } from "../components/SubjectCard";
import { db } from "../db/db";
import { t } from "../i18n";
import { groupClasses, packTitle } from "../lib/library";
import { useApp } from "../state/app";
import { go, navigate, useLive } from "../state/hooks";
import { useSteps } from "../state/path";
import { chapterPath } from "../state/router";
import { groupName } from "./library";

export function Subjects({ classKey }: { classKey?: string }) {
  const app = useApp();
  const steps = useSteps(app.packs);
  const opened = useLive(async () => new Set((await db.progress.toArray()).filter((p) => p.opened).map((p) => p.chapterId)), [], undefined);
  const groups = groupClasses(app.classes);
  const group = classKey ? groups.find((g) => g.key === classKey) : groups[0];
  const rows = readyFirst(group?.classes ?? []);
  const imported = app.packs.filter((p) => p.imported);
  return (
    <div className="pad library">
      <MainHead title={t("nav.subjects")} />
      {(groups.length > 1 || (group && classKey)) && (
        <div role="group" aria-label={t("home.my_classes")} className={groups.length > 3 ? "chips" : "seg tabs-seg"}>
          {groups.map((g) => (
            <button key={g.key} type="button" className={groups.length > 3 ? "chip" : "seg-btn"} aria-pressed={g === group} onClick={() => navigate(`/subjects/${g.key}`, { replace: true })}>{groupName(g)}</button>
          ))}
        </div>
      )}
      {!group && classKey && <p className="card">{t("class.missing")}</p>}
      <ul className="subjects">
        {rows.map((c, i) => (
          <li key={c.classCode} className={i === 0 && rows.length % 2 ? "full" : undefined}>
            <SubjectCard row={c} steps={steps} full={i === 0 && rows.length % 2 === 1} fresh={!!opened && c.index.chapters.some((ch) => ch.announce && !opened.has(ch.chapterId))} />
          </li>
        ))}
      </ul>
      {imported.length > 0 && (
        <section aria-labelledby="imp-h">
          <div className="head"><h2 id="imp-h">{t("home.imported")}</h2></div>
          <ul className="list">
            {imported.map((p) => (
              <li key={p.chapterId}>
                <button type="button" className="item" onClick={() => go(chapterPath(p.chapterId))}>
                  <span className="tile-ic" aria-hidden="true"><Icon name="chapter" /></span>
                  <span className="grow"><b>{packTitle(app.classes, p)}</b></span>
                  <Icon name="chevron-right" size={20} />
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
