import { useEffect, useRef, useState, type CSSProperties } from "react";
import { ChapterCard } from "../components/ChapterCard";
import { Icon } from "../components/Icon";
import { db } from "../db/db";
import { t } from "../i18n";
import { classTone, subjectIcon } from "../lib/classTheme";
import { chapterPlace, groupClasses, newFromTeacher, packFor, published, type Published } from "../lib/library";
import { buildQueue, DEFAULT_NEW_PER_DAY, liveKeys, newCandidates } from "../lib/srs";
import { useApp } from "../state/app";
import { go, useLive } from "../state/hooks";
import { useReplies } from "../state/replies";
import { loadStudySets, openedChapters } from "../state/reviews";
import { chapterPath } from "../state/router";
import { importPack, InstallError } from "../sync/install";
import { countOf, groupName } from "./library";

interface ReviewDue {
  n: number;
  min: number;
}

const reviewTitle = (n: number) => (n === 1 ? t("today.review_one") : t("today.review", { n }));

/** One review item for everything FSRS says is due today, plus today's new items (plan 6.1). */
function useReviewDue(): ReviewDue | undefined {
  const app = useApp();
  const reviewed = useLive(async () => { const r = await db.reviews.orderBy("due").toArray(); return `${r.length}:${Math.max(0, ...r.map((x) => x.reviewedAt))}`; }, [], "");
  const opened = useLive(async () => [...(await openedChapters())].sort().join(), [], "");
  const [due, setDue] = useState<ReviewDue>();
  const newPerDay = app.profile.prefs.srsNewPerDay ?? DEFAULT_NEW_PER_DAY;
  const key = `${app.packs.map((p) => `${p.chapterId}@${p.version}`).join()}|${reviewed}|${opened}|${newPerDay}`;

  useEffect(() => {
    let live = true;
    void (async () => {
      const sets = await loadStudySets(app.packs, app.profile.prefs.chapterLanguage);
      const rows = await db.reviews.toArray();
      const seen = await openedChapters();
      const queue = buildQueue(rows, sets.filter((x) => seen.has(x.pack.chapterId)).flatMap((x) => newCandidates(x.pack.chapterId, x.study)), liveKeys(new Map(sets.map((x) => [x.pack.chapterId, x.live]))), Date.now(), newPerDay);
      if (live) setDue(queue.length ? { n: queue.length, min: Math.max(1, Math.round((queue.length * 20) / 60)) } : undefined);
    })();
    return () => {
      live = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  return due;
}

/**
 * What matters now, built only from data on this phone (plan 4.2): a chapter the teacher has just published, the chapter
 * to carry on with, today's review and a reply from the teacher.
 */
function Today() {
  const app = useApp();
  const replies = useReplies();
  const review = useReviewDue();
  const progress = useLive(() => db.progress.toArray(), [], undefined);
  if (!progress) return null;

  const opened = new Set(progress.filter((p) => p.opened).map((p) => p.chapterId));
  const fresh = newFromTeacher(app.classes, opened);
  const all = published(app.classes);
  const has = (p: Published) => !!packFor(app.packs, p.row.classCode, p.chapter.chapterId);
  const recent = [...progress]
    .filter((p) => p.lastOpenedAt)
    .sort((a, b) => (b.lastOpenedAt ?? "").localeCompare(a.lastOpenedAt ?? ""))
    .flatMap((p) => all.find((x) => x.chapter.chapterId === p.chapterId && has(x)) ?? [])[0];
  // With nothing opened and nothing announced, offer the first chapter there is.
  let next: Published | undefined = recent ?? (fresh ? undefined : all.find(has) ?? all[0]);
  if (next && next.chapter.chapterId === fresh?.chapter.chapterId) next = undefined;
  const number = (p: Published) => chapterPlace(p.row.index, p.chapter.chapterId).number;
  const teacher = fresh?.row.index.teacherName;

  return (
    <div role="region" aria-label={t("today.title")} className="today-stack">
      {fresh && (
        <div className="featured new">
          <ChapterCard key={fresh.chapter.chapterId} row={fresh.row} chapter={fresh.chapter} number={number(fresh)}
            eyebrow={`${teacher ? t("home.new_from", { name: teacher }) : t("home.new_from_teacher")} · ${fresh.row.index.subject}`} />
        </div>
      )}
      {next && (
        <div className="featured">
          <ChapterCard key={next.chapter.chapterId} row={next.row} chapter={next.chapter} number={number(next)}
            eyebrow={`${opened.has(next.chapter.chapterId) ? t("home.continue_learning") : t("home.start_here")} · ${next.row.index.subject}`} />
        </div>
      )}
      {(review || replies.unseen > 0) && (
        <div className="today-tiles">
          {review && (
            <section className="card tile-card" aria-labelledby="rev-h">
              <span className="tile-ic" data-tone="review" aria-hidden="true"><Icon name="flashcards" size={26} /></span>
              <div className="tile-text">
                <h3 id="rev-h">{reviewTitle(review.n)}</h3>
                <p className="muted small">{t("today.min", { n: review.min })}</p>
              </div>
              <button type="button" className="btn ghost wide" onClick={() => go("/review")} aria-label={`${t("today.start")}: ${reviewTitle(review.n)}`}>{t("today.start")}</button>
            </section>
          )}
          {replies.unseen > 0 && (
            <section className="card tile-card" aria-labelledby="rep-h">
              <span className="tile-ic" data-tone="reply" aria-hidden="true"><Icon name="ask" size={26} /></span>
              <div className="tile-text">
                <h3 id="rep-h">{t("today.reply_tile")}</h3>
                <p className="muted small">{t(replies.unseen === 1 ? "today.reply_one" : "today.reply_many", { n: replies.unseen })}</p>
              </div>
              <button type="button" className="btn ghost wide" onClick={() => go(replies.to)} aria-label={`${t("today.read")}: ${t("today.reply_tile")}`}>{t("today.read")}</button>
            </section>
          )}
        </div>
      )}
    </div>
  );
}

function MyClasses() {
  const app = useApp();
  const opened = useLive(async () => new Set((await db.progress.toArray()).filter((p) => p.opened).map((p) => p.chapterId)), [], new Set<string>());
  return (
    <section aria-labelledby="classes-h">
      <h2 id="classes-h" className="section">{t("home.my_classes")}</h2>
      <ul className="class-list">
        {groupClasses(app.classes).map((g) => {
          const teachers = [...new Set(g.classes.map((c) => c.index.teacherName).filter(Boolean))].join(", ");
          return (
            <li key={g.key}>
              <button type="button" className="class-card" style={{ "--tone": classTone(g.grade) } as CSSProperties} onClick={() => go(`/class/${g.key}`)}>
                <span className="class-icon" aria-hidden="true"><Icon name={g.classes.length === 1 ? subjectIcon(g.classes[0].index.subject) : "classes"} size={26} /></span>
                <span className="class-card-text">
                  <strong>{groupName(g)}</strong>
                  <span className="muted small">{[countOf(g.classes.length, "class.one_subject", "class.n_subjects"), teachers].filter(Boolean).join(" · ")}</span>
                </span>
                {g.classes.some((c) => c.index.chapters.some((ch) => ch.announce && !opened.has(ch.chapterId))) && <span className="badge info">{t("chapter.new")}</span>}
                <Icon name="chevron-right" size={20} />
              </button>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

export function Home() {
  const app = useApp();
  const fileRef = useRef<HTMLInputElement>(null);
  const [msg, setMsg] = useState("");
  if (!app.classRow) return <p className="pad" role="status">{t("common.loading")}</p>;
  const imported = app.packs.filter((p) => p.imported);

  const onFile = async (file?: File) => {
    if (!file) return;
    try {
      const pack = await importPack(new Uint8Array(await file.arrayBuffer()));
      setMsg(t("import.done", { title: pack.manifest.title }));
    } catch (e) {
      setMsg(e instanceof InstallError && e.code === "already" ? t("import.already") : t("import.failed"));
    }
    if (fileRef.current) fileRef.current.value = "";
  };

  return (
    <div className="home pad library">
      <h1 className="sr-only">{t("nav.home")}</h1>
      <Today />
      <MyClasses />
      {imported.length > 0 && (
        <section aria-labelledby="imp-h">
          <h2 id="imp-h" className="section">{t("home.imported")}</h2>
          <ul className="cards">
            {imported.map((p) => (
              <li key={p.chapterId} className="card">
                <h3>{p.manifest.title}</h3>
                <button type="button" className="btn wide" onClick={() => go(chapterPath(p.chapterId))}>{t("chapter.open")} <Icon name="arrow" size={20} /></button>
              </li>
            ))}
          </ul>
        </section>
      )}
      <div className="card import-card">
        <h2><Icon name="folder" size={24} /> {t("import.title")}</h2>
        <p className="muted small">{t("import.help")}</p>
        <input ref={fileRef} id="import-file" type="file" accept=".zip,application/zip" className="sr-only" aria-label={t("import.button")} tabIndex={-1} onChange={(e) => void onFile(e.target.files?.[0])} />
        <button type="button" className="btn ghost" onClick={() => fileRef.current?.click()}>
          <Icon name="file" size={20} /> {t("import.button")}
        </button>
        {msg && <p role="status">{msg}</p>}
      </div>
    </div>
  );
}
