/** What the student did this week, each chapter, and what is remembered (UI §9). Worked out on this phone; no ranks. */
import { useEffect, useState } from "react";
import { Icon } from "../components/Icon";
import { OverBar } from "../components/OverBar";
import { Ring } from "../components/Ring";
import { Scene, Thumb } from "../components/Scene";
import { db } from "../db/db";
import { getLang, t, subjectName } from "../i18n";
import { termRecognition } from "../lib/ladder";
import { chapterPlace, published } from "../lib/library";
import { chapterArt } from "../lib/look";
import { chapterSteps } from "../lib/path";
import { itemId, recall, type SrsOptions } from "../lib/srs";
import { quizTrend, week, type Day } from "../lib/stats";
import { wordsToPractise } from "../lib/words";
import { useApp } from "../state/app";
import { useLive } from "../state/hooks";
import { stepRoute } from "../state/path";
import { loadStudySets, type ChapterStudy } from "../state/reviews";
import { chapterPath, go } from "../state/router";

/** A local "YYYY-MM-DD" as a short date or weekday in the app's language. */
const dayName = (day: string, options: Intl.DateTimeFormatOptions) =>
  new Intl.DateTimeFormat(`${getLang()}-IN`, options).format(new Date(`${day}T12:00:00`));

/** The minutes of each day. A tap on a day shows its number. */
function WeekChart({ days }: { days: Day[] }) {
  const [picked, setPicked] = useState<string>();
  const most = Math.max(1, ...days.map((d) => d.minutes));
  const shown = picked ?? days.filter((d) => d.minutes).pop()?.day ?? days.find((d) => d.today)?.day;
  return (
    <div className="chart" role="group" aria-label={t("progress.chart")}>
      {days.map((d) => (
        <button key={d.day} type="button" disabled={d.later} aria-pressed={shown === d.day} aria-label={t("progress.day", { day: dayName(d.day, { weekday: "long" }), n: d.minutes })} onClick={() => setPicked(d.day)}>
          <b>{shown === d.day && t("progress.min", { n: d.minutes })}</b>
          <i style={{ height: d.minutes ? Math.max(8, (d.minutes / most) * 92) : 4 }} />
          <span>{dayName(d.day, { weekday: "short" })}</span>
        </button>
      ))}
    </div>
  );
}

const Head = ({ title, note }: { title: string; note?: string }) => <div className="head"><h2>{title}</h2>{note && <span>{note}</span>}</div>;

export function Progress() {
  const app = useApp();
  const stored = useLive(() => Promise.all([db.progress.toArray(), db.reviews.toArray(), db.days.toArray()]), [], null);
  const [sets, setSets] = useState<ChapterStudy[] | null>(null);
  const appLanguage = app.profile.uiLang;
  // The chapter files are read again only when a chapter or its reading language changes.
  const key = `${app.packs.map((p) => `${p.chapterId}@${p.version}`).join()}|${appLanguage}|${stored?.[0].map((p) => p.language).join()}`;
  useEffect(() => {
    let live = true;
    void loadStudySets(app.packs, appLanguage).then((x) => live && setSets(x));
    return () => {
      live = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);

  if (!stored || !sets) {
    return (
      <div className="scene-page">
        <Scene name="peaks" className="hero" sea={<div className="chart" role="status" aria-label={t("common.loading")} />}><h1>{t("progress.title")}</h1></Scene>
      </div>
    );
  }

  const [progress, reviews, days] = stored;
  const now = Date.now();
  const opts: SrsOptions = { short: !!app.profile.prefs.srsShort };
  const byChapter = new Map(progress.map((p) => [p.chapterId, p]));
  const places = published(app.classes);
  const ordered = [...sets].sort((a, b) => (byChapter.get(b.pack.chapterId)?.lastOpenedAt ?? "").localeCompare(byChapter.get(a.pack.chapterId)?.lastOpenedAt ?? ""));

  const thisWeek = week(days, now);
  const studied = thisWeek.days.filter((d) => d.studied).length;
  const results = progress.flatMap((p) => p.quizResults);
  const trend = quizTrend(results);
  const words = termRecognition(results);
  const cardRows = new Map(reviews.filter((r) => r.kind === "card").map((r) => [`${r.chapterId}|${r.itemId}`, r]));
  let cards = 0;
  let practised = 0;
  let sum = 0;
  for (const s of sets)
    for (const c of s.study.flashcards) {
      cards++;
      const row = cardRows.get(`${s.pack.chapterId}|${itemId("card", c.id)}`);
      if (!row) continue;
      practised++;
      sum += recall(row.card, now, opts);
    }
  const remembered = Math.round(sum);

  const chapter = (s: ChapterStudy) => {
    const id = s.pack.chapterId;
    const mine = byChapter.get(id);
    const state = chapterSteps(s.content, s.study, s.mindmap, mine);
    const done = state.steps.filter((x) => x.done).length;
    const total = state.steps.length;
    const known = state.steps.find((x) => x.id === "cards");
    const at = places.find((p) => p.chapter.chapterId === id);
    const subject = at?.row.index.subject ?? "";
    const hard = wordsToPractise(s.glossary.terms, s.study.flashcards, s.study.quiz, mine);
    // Only words that have a card can be practised.
    const topics = s.glossary.terms.filter((term) => hard.has(term.id) && s.study.flashcards.some((c) => c.termId === term.id));
    const next = state.resume?.id ?? state.next;
    const about = known ? t("progress.known", { subject: subjectName(subject), n: known.count, total: known.total }) : subjectName(subject);
    return (
      <li key={id} className="card pcard">
        <button type="button" onClick={() => go(chapterPath(id))}>
          <Thumb subject={subject} name={chapterArt(subject, at?.chapter.title ?? s.title, at ? chapterPlace(at.row.index, id).number - 1 : 0)} share={`ch-${id}`} />
          <span className="grow"><b lang={s.lang}>{s.title}</b><small>{about.replace(/^, /, "")}</small></span>
          <Ring n={done} total={total} size={56} width={6} text={`${done}/${total}`} label={t("book.steps", { n: done, total })} />
        </button>
        {(topics.length > 0 || next) && (
          <div className="foot-row">
            <span className="grow">
              <small>{t(topics.length ? "progress.needs" : "learn.next_step")}</small>
              {topics.length ? <span lang={s.lang}>{topics.slice(0, 4).map((x) => x.localized).join(", ")}</span> : t(`step.${next}`)}
            </span>
            <button type="button" className="btn tonal small-btn" onClick={() => go(topics.length ? chapterPath(id, "cards", { only: "practise" }) : stepRoute(id, state, mine?.lastParagraph))}>
              {t(topics.length ? "progress.practise" : "learn.continue")}
            </button>
          </div>
        )}
      </li>
    );
  };

  return (
    <div className="scene-page progress">
      <OverBar main title={t("progress.title")} />
      <Scene name="peaks" className="hero" sea={<WeekChart days={thisWeek.days} />}>
        <h1><span className="sr-only">{t("progress.title")}: </span>{thisWeek.minutes === 1 ? t("progress.minutes_one") : t("progress.minutes", { n: thisWeek.minutes })}</h1>
        <p>{studied === 0 ? t("progress.week_none") : studied === 1 ? t("progress.week_day") : t("progress.week_days", { n: studied })}</p>
      </Scene>
      <div className="page">
        <ul className="stats">
          {([[thisWeek.answers, "answers"], [thisWeek.words, "words"], [t("progress.min", { n: thisWeek.listenMinutes }), "listening"]] as const).map(([n, name]) => (
            <li key={name}><b>{n}</b> <small>{t(`progress.week.${name}`)}</small></li>
          ))}
        </ul>

        {!sets.length ? (
          <section className="card none-yet">
            <p>{t("progress.empty")}</p>
            <button type="button" className="btn" onClick={() => go("/subjects")}><Icon name="subjects" /> {t("nav.subjects")}</button>
          </section>
        ) : (
          <>
            <section>
              <Head title={t("progress.chapters")} note={t("progress.on_phone", { n: sets.length })} />
              <ul className="pcards">{ordered.map(chapter)}</ul>
            </section>

            <section>
              <Head title={t("progress.trend")} note={trend.length ? t("progress.trend_note") : undefined} />
              <div className="card">
                {trend.length === 0 && <p className="muted">{t("progress.trend_empty")}</p>}
                {trend.length > 0 && (
                  <ul className="scores">
                    {trend.map((d) => (
                      <li key={d.day}>
                        <b aria-hidden="true">{d.right}/{d.total}</b>
                        <i style={{ height: Math.max(4, (d.right / d.total) * 96) }} />
                        <span aria-hidden="true">{dayName(d.day, { day: "numeric", month: "short" })}</span>
                        <span className="sr-only">{t("progress.trend_day", { day: dayName(d.day, { day: "numeric", month: "long" }), right: d.right, total: d.total })}</span>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </section>

            <section>
              <Head title={t("progress.memory")} />
              <div className="list">
                <div className="item">
                  <Ring n={remembered} total={cards || 1} size={56} width={6} text={String(remembered)} />
                  <span className="grow"><b>{t("progress.recall")}</b><small>{practised > 0 ? t("progress.recall_about", { n: remembered, total: cards }) : t("progress.recall_empty")}</small></span>
                </div>
                {words.total > 0 && (
                  <div className="item">
                    <Ring n={words.correct} total={words.total} size={56} width={6} text={String(words.correct)} />
                    <span className="grow"><b>{t("progress.english")}</b><small>{t("progress.english_body", words)}</small></span>
                  </div>
                )}
              </div>
            </section>
          </>
        )}

        <p className="muted small">{t("progress.private")}</p>
      </div>
    </div>
  );
}
