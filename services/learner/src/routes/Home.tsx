/** Home: the chapter being studied with one thing to do now, a short list for today, the subjects, and this week. */
import { useState } from "react";
import brand from "@brand";
import { ChapterMenu } from "../components/ChapterMenu";
import { ChapterNow } from "../components/ChapterNow";
import { BrandMark, Icon } from "../components/Icon";
import { Bell, coverOf, NewChapterRow, ReplyItem } from "../components/Notifications";
import { OverBar } from "../components/OverBar";
import { Scene } from "../components/Scene";
import { Tone } from "../components/Rows";
import { readyFirst, SubjectCard } from "../components/SubjectCard";
import { db, type DayRow, type ProgressRow } from "../db/db";
import { getLang, t, subjectName } from "../i18n";
import { coverIn, chapterPlace, groupClasses, newFromTeacher, published, studying, type Published } from "../lib/library";
import { calendarWeek } from "../lib/stats";
import { useApp } from "../state/app";
import { useChapterItem } from "../state/chapterItem";
import { go, navigate, useLive } from "../state/hooks";
import { reviewTitle, useReviewDue } from "../state/notices";
import { useSteps } from "../state/path";
import { useReplies } from "../state/replies";
import { chapterPath } from "../state/router";

const locale = () => `${getLang()}-IN`;

/** The words in the sky: a greeting and the date. */
function Greeting() {
  const app = useApp();
  const now = new Date();
  const part = now.getHours() < 12 ? "morning" : now.getHours() < 17 ? "afternoon" : "evening";
  return (
    <>
      <h1>{t(`home.${part}`, { name: app.profile.account?.name.trim().split(/\s+/)[0] ?? "" })}</h1>
      <p>{new Intl.DateTimeFormat(locale(), { weekday: "long", day: "numeric", month: "long" }).format(now)}</p>
    </>
  );
}

function ChapterScene({ at }: { at: Published }) {
  const item = useChapterItem(at.row, at.chapter);
  const [more, setMore] = useState(false);
  const { chapterId } = at.chapter;
  const { title } = item;
  const { subject } = at.row.index;
  return (
    <Scene subject={subject} cover={coverOf(at)} share={`ch-${chapterId}`} className="hero" sea={
      <>
        <div className="sea-head">
          <h2 className="sc-title">
            <button type="button" onClick={item.learn}>
              <small>{t("progress.place", { subject: subjectName(subject), n: chapterPlace(at.row.index, chapterId).number })}</small>
              <b lang={item.titleLang}>{title}</b>
            </button>
          </h2>
          {item.pack && (
            <button type="button" className="icon-btn ghost" aria-haspopup="dialog" aria-label={t("book.more", { title })} onClick={() => setMore(true)}><Icon name="more" /></button>
          )}
        </div>
        <ChapterNow item={item} />
        {more && <ChapterMenu item={item} chapter={at.chapter} title={t("menu.title")} onClose={() => setMore(false)} />}
      </>
    }>
      <Greeting />
    </Scene>
  );
}

/** At most this many new chapters are named; the rest are one line that opens Subjects. */
const NAMED = 3;

/** What there is to do, built only from data on this phone: new chapters, a teacher's reply, and the daily review. */
function Today({ fresh }: { fresh: Published[] }) {
  const replies = useReplies();
  const review = useReviewDue();
  const named = fresh.slice(0, NAMED);
  const more = fresh.length - named.length;
  const n = fresh.length + (replies.first ? 1 : 0) + (review ? 1 : 0);
  return (
    <section aria-labelledby="today-h" className="home-today">
      <div className="head"><h2 id="today-h">{t("today.title")}</h2>{n > 0 && <span>{t(n === 1 ? "today.one_thing" : "today.n_things", { n })}</span>}</div>
      {n === 0 ? <p className="list list-note">{t("today.clear")}</p> : (
        <ul className="list">
          {named.map((p) => (
            <li key={`${p.row.classCode}/${p.chapter.chapterId}`}>
              <NewChapterRow p={p} share onOpen={() => go(chapterPath(p.chapter.chapterId))} />
            </li>
          ))}
          {more > 0 && (
            <li>
              <button type="button" className="item" onClick={() => go("/subjects")}>
                <Tone icon="subjects" />
                <span className="grow"><b>{t(more === 1 ? "today.one_more" : "today.n_more", { n: more })}</b></span>
                <Icon name="chevron-right" size={20} />
              </button>
            </li>
          )}
          {replies.first && <li><ReplyItem reply={replies.first} text={replies.unseen === 1 ? undefined : t("today.reply_many", { n: replies.unseen })} onOpen={() => go(replies.to)} /></li>}
          {review && (
            <li>
              <button type="button" className="item" onClick={() => go("/review")}>
                <Tone icon="flashcards" tone={3} />
                <span className="grow"><b>{reviewTitle(review.n)}</b><small>{t("today.min", { n: review.min })}</small></span>
                <Icon name="chevron-right" size={20} />
              </button>
            </li>
          )}
        </ul>
      )}
    </section>
  );
}

function Week({ days }: { days: DayRow[] }) {
  const week = calendarWeek(days, Date.now());
  const n = week.filter((d) => d.studied).length;
  const name = (day: string) => new Intl.DateTimeFormat(locale(), { weekday: "short" }).format(new Date(`${day}T12:00:00`));
  return (
    <section aria-labelledby="week-h" className="home-week">
      <div className="head"><h2 id="week-h">{t("progress.week")}</h2></div>
      <button type="button" className="week" onClick={() => go("/progress")} aria-label={t(n === 1 ? "home.week_one" : "home.week_label", { n })}>
        {week.map((d) => (
          <span key={d.day} className={[d.studied ? "on" : "", d.today ? "today" : "", d.later ? "later" : ""].join(" ").trim() || undefined}>
            <i>{d.studied && <Icon name="check" size={18} />}</i>{name(d.day)}
          </span>
        ))}
      </button>
    </section>
  );
}

// Kept between visits, so a page that folds back into Home finds its card at once.
let known: { progress: ProgressRow[]; days: DayRow[] } | undefined;

export function Home() {
  const app = useApp();
  const steps = useSteps(app.packs);
  const stored = useLive(async () => (known = { progress: await db.progress.toArray(), days: await db.days.toArray() }), [], known);
  // The tutor and the teacher chat of the chapter Home is about.
  const chat = (chapterId: string) => (
    <button type="button" className="icon-btn ghost chat" onClick={() => navigate(chapterPath(chapterId, "ask"), { direct: true })} aria-label={t("nav.chat")}>
      <Icon name="ask" />
    </button>
  );
  const bar = (subject?: string, chapterId?: string) => <OverBar subject={subject} cover={chapterId ? coverIn(app.classes, chapterId) : undefined} brand={<span className="brand"><BrandMark />{brand.name}<em className="ai-badge" aria-hidden="true">{brand.badge}</em></span>}>{chapterId && chat(chapterId)}<Bell /></OverBar>;
  if (!app.classRow || !stored) {
    return (
      <div className="scene-page home">
        {bar()}
        <div className="scene scene-skeleton" role="status" aria-label={t("common.loading")} />
        <div className="page"><div className="skeleton" /><div className="skeleton" /></div>
      </div>
    );
  }

  const opened = new Set(stored.progress.filter((p) => p.opened).map((p) => p.chapterId));
  const waiting = newFromTeacher(app.classes, opened);
  // With nothing on the phone, the newest chapter from the teacher is offered, or else the first there is.
  const now = studying(app.classes, app.packs, stored.progress) ?? waiting[0] ?? published(app.classes)[0];
  const fresh = waiting.filter((p) => p.chapter.chapterId !== now?.chapter.chapterId);
  const rows = readyFirst(groupClasses(app.classes).flatMap((g) => g.classes));
  const isFresh = new Set(waiting.map((p) => p.row.classCode));
  return (
    <div className="scene-page home">
      {bar(now?.row.index.subject, now?.chapter.chapterId)}
      {now ? <ChapterScene key={`${now.row.classCode}/${now.chapter.chapterId}`} at={now} /> : (
        <Scene name="notes" className="hero" sea={<p className="sc-note">{t("home.no_chapters")}</p>}><Greeting /></Scene>
      )}
      <div className="page">
        <Today fresh={fresh} />
        <section aria-labelledby="subjects-h" className="home-subjects">
          <div className="head"><h2 id="subjects-h">{t("nav.subjects")}</h2><button type="button" className="link-btn plain" onClick={() => go("/subjects")}>{t("home.see_all")}</button></div>
          <ul className="rail">{rows.map((row) => <li key={row.classCode}><SubjectCard row={row} steps={steps} fresh={isFresh.has(row.classCode)} /></li>)}</ul>
        </section>
        <Week days={stored.days} />
      </div>
    </div>
  );
}
