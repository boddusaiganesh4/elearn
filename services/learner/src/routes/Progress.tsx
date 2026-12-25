/** What you know now, per chapter, and what to do next (UI §9, plan 4.2). Worked out on this phone; no ranks. */
import { MainHead } from "../components/PageHead";
import { useEffect, useState } from "react";
import { db } from "../db/db";
import { getLang, t } from "../i18n";
import { termRecognition } from "../lib/ladder";
import { chapterPlace, published } from "../lib/library";
import { chapterSteps, type PathState, type Step } from "../lib/path";
import { itemId, recall, type SrsOptions } from "../lib/srs";
import { quizTrend, week } from "../lib/stats";
import { wordsToPractise } from "../lib/words";
import { useApp } from "../state/app";
import { useLive } from "../state/hooks";
import { stepRoute } from "../state/path";
import { loadStudySets, type ChapterStudy } from "../state/reviews";
import { chapterPath, go } from "../state/router";

/** A local "YYYY-MM-DD" as a short date or weekday in the app's language. */
const dayName = (day: string, options: Intl.DateTimeFormatOptions) =>
  new Intl.DateTimeFormat(getLang() === "hi" ? "hi-IN" : "en-IN", options).format(new Date(`${day}T12:00:00`));

function StepChips({ steps }: { steps: Step[] }) {
  return (
    <ul className="step-chips">
      {steps.map((s) => {
        const partly = !s.done && s.id === "cards" && s.count > 0;
        return (
          <li key={s.id} className={s.done ? "done" : partly ? "now" : ""}>
            <span aria-hidden="true">{s.done ? "✓" : partly ? "●" : "○"} </span>
            {partly ? t("progress.cards_of", { n: s.count, total: s.total }) : t(`step.short.${s.id}`)}
            {!partly && <span className="sr-only">, {t(s.done ? "step.done" : "progress.not_done")}</span>}
          </li>
        );
      })}
    </ul>
  );
}

export function Progress() {
  const app = useApp();
  const stored = useLive(() => Promise.all([db.progress.toArray(), db.reviews.toArray(), db.days.toArray()]), [], null);
  const [sets, setSets] = useState<ChapterStudy[] | null>(null);
  const fallback = app.profile.prefs.chapterLanguage;
  // The chapter files are read again only when a chapter or its reading language changes.
  const key = `${app.packs.map((p) => `${p.chapterId}@${p.version}`).join()}|${fallback}|${stored?.[0].map((p) => p.language).join()}`;
  useEffect(() => {
    let live = true;
    void loadStudySets(app.packs, fallback).then((x) => live && setSets(x));
    return () => {
      live = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);

  if (!stored || !sets)
    return (
      <div className="pad progress-page">
        <h1>{t("progress.title")}</h1>
        <div className="skeleton" role="status" aria-label={t("common.loading")} />
      </div>
    );

  const [progress, reviews, days] = stored;
  const now = Date.now();
  const opts: SrsOptions = { short: !!app.profile.prefs.srsShort };
  const byChapter = new Map(progress.map((p) => [p.chapterId, p]));
  const places = published(app.classes);
  const ordered = [...sets].sort((a, b) => (byChapter.get(b.pack.chapterId)?.lastOpenedAt ?? "").localeCompare(byChapter.get(a.pack.chapterId)?.lastOpenedAt ?? ""));

  const thisWeek = week(days, now);
  const results = progress.flatMap((p) => p.quizResults);
  const trend = quizTrend(results);
  const words = termRecognition(results);
  const cardRows = new Map(reviews.filter((r) => r.kind === "card").map((r) => [`${r.chapterId}|${r.itemId}`, r]));
  let cards = 0;
  let practised = 0;
  let remembered = 0;
  for (const s of sets)
    for (const c of s.study.flashcards) {
      cards++;
      const row = cardRows.get(`${s.pack.chapterId}|${itemId("card", c.id)}`);
      if (!row) continue;
      practised++;
      remembered += recall(row.card, now, opts);
    }

  return (
    <div className="pad progress-page">
      <MainHead title={t("progress.title")} />

      {!sets.length && (
        <div className="card empty-state">
          <p>{t("progress.empty")}</p>
          <button type="button" className="btn" onClick={() => go("/")}>{t("nav.home")}</button>
        </div>
      )}

      <ul className="cards progress-list">
        {ordered.map((s) => {
          const id = s.pack.chapterId;
          const mine = byChapter.get(id);
          const state: PathState = chapterSteps(s.content, s.study, s.mindmap, mine);
          const at = places.find((p) => p.chapter.chapterId === id);
          const hard = wordsToPractise(s.glossary.terms, s.study.flashcards, s.study.quiz, mine);
          // Only words that have a card can be practised.
          const topics = s.glossary.terms.filter((term) => hard.has(term.id) && s.study.flashcards.some((c) => c.termId === term.id));
          const next = state.resume?.id ?? state.next;
          return (
            <li key={id} className="card progress-card">
              <div>
                {at && <p className="muted small">{t("progress.place", { subject: at.row.index.subject, n: chapterPlace(at.row.index, id).number })}</p>}
                <h2>{s.title}</h2>
              </div>
              <StepChips steps={state.steps} />
              {topics.length > 0 ? (
                <>
                  <div>
                    <p className="muted small">{t("words.practise_tab")}</p>
                    <div className="topic-row">
                      {topics.slice(0, 4).map((term) => (
                        <button key={term.id} type="button" className="chip" lang={s.lang} onClick={() => go(chapterPath(id, "cards", { only: "practise", node: term.id }))}>
                          {term.localized}
                        </button>
                      ))}
                    </div>
                  </div>
                  <button type="button" className="btn tonal wide" onClick={() => go(chapterPath(id, "cards", { only: "practise" }))}>
                    {t("progress.practise")}
                  </button>
                </>
              ) : (
                <button type="button" className="btn tonal wide" onClick={() => go(stepRoute(id, state, mine?.lastParagraph))}>
                  {next ? `${t("learn.continue")}: ${t(`step.${next}`)}` : t("chapter.open")}
                </button>
              )}
            </li>
          );
        })}
      </ul>

      {sets.length > 0 && (
        <>
          <h2 className="section">{t("progress.week")}</h2>
          <ul className="stat-grid">
            {([["learning", thisWeek.learnMinutes], ["listening", thisWeek.listenMinutes], ["answers", thisWeek.answers], ["words", thisWeek.words]] as const).map(([name, n]) => (
              <li key={name} className="card">
                <b>{name === "learning" || name === "listening" ? t("progress.min", { n }) : n}</b>
                <span className="muted small">{t(`progress.week.${name}`)}</span>
              </li>
            ))}
          </ul>

          <section className="card">
            <h2 className="card-title">{t("progress.trend")}</h2>
            {trend.length === 0 && <p className="muted small">{t("progress.trend_empty")}</p>}
            {trend.length > 0 && (
              <ul className="trend">
                {trend.map((d) => (
                  <li key={d.day}>
                    <i style={{ height: `${Math.round((d.right / d.total) * 80)}px` }} aria-hidden="true" />
                    <span className="small" aria-hidden="true">{d.right}/{d.total}</span>
                    <span className="muted small" aria-hidden="true">{dayName(d.day, { day: "numeric", month: "short" })}</span>
                    <span className="sr-only">{t("progress.trend_day", { day: dayName(d.day, { day: "numeric", month: "long" }), right: d.right, total: d.total })}</span>
                  </li>
                ))}
              </ul>
            )}
          </section>

          <section className="card">
            <h2 className="card-title">{t("progress.recall")}</h2>
            {practised > 0 && <div className="recall-track" aria-hidden="true"><span style={{ width: `${(remembered / cards) * 100}%` }} /></div>}
            <p className="muted small">{practised > 0 ? t("progress.recall_about", { n: Math.round(remembered), total: cards }) : t("progress.recall_empty")}</p>
          </section>

          {words.total > 0 && (
            <section className="card">
              <h2 className="card-title">{t("progress.english")}</h2>
              <p className="muted small">{t("progress.english_body", { correct: words.correct, total: words.total })}</p>
            </section>
          )}

          <section className="card">
            <h2 className="card-title">{t("progress.days")}</h2>
            <ul className="week-days">
              {thisWeek.days.map((d) => (
                <li key={d.day} className={d.studied ? "studied" : ""}>
                  <span className="day-mark" aria-hidden="true">{d.studied ? "✓" : "·"}</span>
                  <span className="muted small" aria-hidden="true">{dayName(d.day, { weekday: "narrow" })}</span>
                  <span className="sr-only">{t(d.studied ? "progress.studied" : "progress.not_studied", { day: dayName(d.day, { weekday: "long" }) })}</span>
                </li>
              ))}
            </ul>
          </section>
        </>
      )}

      <p className="muted small center">{t(app.profile.shareProgress ? "progress.shared" : "progress.private")}</p>
    </div>
  );
}
