"use client";

/** Insights across classes: what students ask and mark as confusing, and whether the chapters have reached them. */
import Link from "next/link";
import { useEffect, useState, type CSSProperties } from "react";
import { t } from "@/i18n";
import { Loading } from "@/components/common";
import { Art, coverFrom, coverVars, subjectCover } from "@/components/flow/Cover";
import { Icon, type IconName } from "@/components/icons";
import { Breadcrumb, Pagination, usePaged } from "@/components/ui";
import { get } from "@/lib/web/api";
import { classTone } from "@/lib/web/classTheme";
import { countText } from "@/lib/web/groups";
import { plainText } from "@/lib/web/markers";
import { useMedia } from "@/lib/web/frame";
import { useOverview } from "@/lib/web/overview";
import type { ClassView, Insights } from "@/lib/types";
import "../pages.css";
import "./analytics.css";

type Row = { c: ClassView; i: Insights | null };
const PAGE_SIZE = 10;
const DAYS = 14;
const SENTENCES = 5;

/** Average across the quizzes the server showed (each already has enough learners behind it), weighted by attempts. */
function quizScore(i: Insights | null): number | null {
  const attempts = i?.quizzes.reduce((n, q) => n + q.attempts, 0) ?? 0;
  return attempts ? Math.round((i!.quizzes.reduce((n, q) => n + q.correctRate * q.attempts, 0) / attempts) * 100) : null;
}

const dayOf = (d: Date) => `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;
const shortDay = (d: Date) => d.toLocaleDateString([], { day: "numeric", month: "short" });

// ---------------------------------------------------------------- questions each day

function DailyChart({ days }: { days: { date: Date; n: number }[] }) {
  const [on, setOn] = useState<number | null>(null);
  // On a phone the drawing is made narrower, not shrunk, so its figures stay readable; every other day is named there.
  const narrow = useMedia("(max-width: 599.98px)");
  const W = narrow ? 340 : 960;
  const H = narrow ? 200 : 220;
  const max = Math.ceil(Math.max(4, ...days.map((d) => d.n)) / 2) * 2;
  const step = W / days.length;
  const bar = Math.min(22, step * 0.64);
  const y = (n: number) => H - 24 - (n / max) * (H - 52);
  const peak = days.reduce((best, d, k) => (d.n >= days[best].n ? k : best), 0);
  return (
    <svg className={narrow ? "an-chart narrow" : "an-chart"} viewBox={`0 0 ${W} ${H}`} role="img" aria-label={t("anDailyAlt")}>
      {[0, 0.5, 1].map((f) => (
        <g key={f}>
          <line x1="0" x2={W} y1={y(max * f)} y2={y(max * f)} className="grid" />
          <text x="0" y={y(max * f) - 4} className="axis">{Math.round(max * f)}</text>
        </g>
      ))}
      {days.map((d, k) => {
        const x = k * step + step / 2 - bar / 2;
        const top = y(d.n);
        const base = y(0);
        const r = Math.min(4, bar / 2, (base - top) / 2);
        return (
          <g key={d.date.getTime()} className="bar" style={{ "--i": k } as CSSProperties} onPointerEnter={() => setOn(k)} onPointerLeave={() => setOn(null)}>
            <title>{`${shortDay(d.date)}: ${countText(d.n, "anOneQuestion", "anQuestions")}`}</title>
            <rect x={k * step} y="0" width={step} height={H} className="hit" />
            {d.n > 0 && <path className="column" d={`M${x} ${base}V${top + r}q0-${r} ${r}-${r}h${bar - 2 * r}q${r} 0 ${r} ${r}V${base}z`} />}
            {(on === k || (on === null && k === peak && d.n > 0)) && <text x={x + bar / 2} y={top - 6} className="value">{d.n}</text>}
            {(!narrow || (days.length - 1 - k) % 2 === 0) && <text x={x + bar / 2} y={H - 6} className="axis mid">{d.date.getDate()}</text>}
          </g>
        );
      })}
    </svg>
  );
}

// ---------------------------------------------------------------- page

export default function Analytics() {
  const { data } = useOverview();
  const [rows, setRows] = useState<Row[] | null>(null);
  const [picked, setPicked] = useState("");
  const [view, setView] = useState<"chart" | "table">("chart");
  const codes = data?.classes.map((c) => c.classCode).join(",");

  useEffect(() => {
    if (!data) return;
    let stale = false;
    void Promise.all(data.classes.map(async (c) => ({ c, i: await get<Insights>(`/v1/classes/${c.classCode}/insights?days=${DAYS}`).catch(() => null) })))
      .then((r) => { if (!stale) setRows(r); });
    return () => { stale = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- reload only when the set of classes changes
  }, [codes]);

  const shown = (rows ?? []).filter((r) => !picked || r.c.classCode === picked);
  const paged = usePaged(shown, PAGE_SIZE, picked);

  if (!data || !rows) return <div className="page"><Loading /></div>;

  const label = (c: ClassView) => (c.section?.trim() ? `${t("classGroupName", { n: c.grade, section: c.section.trim() })} · ${c.subject}` : c.name);
  const questions = shown.flatMap((r) => r.i?.escalatedQuestions ?? []);
  const waiting = questions.filter((q) => !q.replied);
  const oldest = waiting.map((q) => q.occurredAt).sort()[0];
  const today = new Date();
  const days = Array.from({ length: DAYS }, (_, k) => ({ date: new Date(today.getFullYear(), today.getMonth(), today.getDate() - (DAYS - 1 - k)), n: 0 }));
  const slot = new Map(days.map((d) => [dayOf(d.date), d]));
  let answered = 0;
  for (const q of questions) {
    const day = slot.get(dayOf(new Date(q.occurredAt)));
    if (!day) continue;
    day.n += 1;
    if (q.replied) answered += 1;
  }
  const sentences = shown.flatMap(({ c, i }) => (i?.flaggedSentences ?? []).map((f) => ({ ...f, c, learners: f.learners ?? f.count })))
    .sort((a, b) => b.learners - a.learners);
  const marks = sentences.reduce((n, s) => n + s.learners, 0);
  const most = Math.max(1, ...sentences.map((s) => s.learners));
  const reach = data.reach.filter((r) => !picked || r.classCode === picked);
  const have = reach.reduce((n, r) => n + r.have, 0);
  const students = reach.reduce((n, r) => n + r.students, 0);
  const chapterOf = (classCode: string, chapterId?: string) => data.chapters.find((x) => x.classCode === classCode && x.chapterId === chapterId);
  const floor = rows.find((r) => r.i)?.i?.minGroup;
  const anyActive = shown.some((r) => r.i?.activeLearners);
  const anyScore = shown.some((r) => quizScore(r.i) !== null);

  const tiles: { icon: IconName; value: number; name: string; sub: string; warn?: boolean }[] = [
    { icon: "chat", value: waiting.length, name: t("anWaiting"), sub: oldest ? t("anOldest", { day: shortDay(new Date(oldest)) }) : t("anNoneWaiting"), warn: waiting.length > 0 },
    { icon: "tick", value: answered, name: t("chatShowAnswered"), sub: t("anAnsweredSub") },
    { icon: "flag", value: marks, name: t("anMarks"), sub: sentences.length ? countText(sentences.length, "anOneSentence", "anSentences") : t("anNoneMarked") },
    { icon: "download", value: have, name: t("anPhones"), sub: t("anOfStudents", { n: students }) },
  ];

  return (
    <div className="page an">
      <Breadcrumb items={[{ label: t("navAnalytics") }]} />
      <header className="a-head">
        <div>
          <h1>{t("navAnalytics")}</h1>
          <p>{t("anHelp")}</p>
        </div>
        {rows.length > 1 && (rows.length <= 4 ? (
          <div className="a-seg" role="group" aria-label={t("chatAllClasses")}>
            {[{ code: "", name: t("chatAllClasses") }, ...rows.map((r) => ({ code: r.c.classCode, name: r.c.section?.trim() ? `${r.c.grade} ${r.c.section.trim()} · ${r.c.subject}` : r.c.name }))].map((o) => (
              <button key={o.code} type="button" aria-pressed={picked === o.code} onClick={() => setPicked(o.code)}>{o.name}</button>
            ))}
          </div>
        ) : (
          <select className="an-pick" aria-label={t("chatAllClasses")} value={picked} onChange={(e) => setPicked(e.target.value)}>
            <option value="">{t("chatAllClasses")}</option>
            {rows.map((r) => <option key={r.c.classCode} value={r.c.classCode}>{label(r.c)}</option>)}
          </select>
        ))}
      </header>

      {rows.length === 0 ? <p className="a-card">{t("classesEmpty")}</p> : (
        <>
          <p className="a-note"><Icon name="shield" size={18} />{t("anNote")}</p>
          <ul className="a-tiles">
            {tiles.map((x, k) => (
              <li key={x.name} className={x.warn ? "a-card a-in warn" : "a-card a-in"} style={{ "--i": k + 1 } as CSSProperties}>
                <span aria-hidden="true"><Icon name={x.icon} size={22} /></span>
                <b>{x.value}</b>
                <p>{x.name}<small>{x.sub}</small></p>
              </li>
            ))}
          </ul>

          <section className="a-card a-in" style={{ "--i": 5 } as CSSProperties} aria-labelledby="daily-h">
            <div className="a-card-head">
              <h2 id="daily-h">{t("anDaily")}</h2>
              <small className="muted">{shortDay(days[0].date)} – {shortDay(days[DAYS - 1].date)}</small>
              <div className="a-seg a-end">
                {(["chart", "table"] as const).map((v) => <button key={v} type="button" aria-pressed={view === v} onClick={() => setView(v)}>{t(v === "chart" ? "anChart" : "anTable")}</button>)}
              </div>
            </div>
            {view === "chart" ? <DailyChart days={days} /> : (
              <div className="an-table-wrap">
                <table className="people-table">
                  <thead><tr><th scope="col">{t("anDay")}</th><th scope="col" className="num">{t("statQuestions")}</th></tr></thead>
                  <tbody>{days.map((d) => <tr key={d.date.getTime()}><th scope="row">{shortDay(d.date)}</th><td className="num">{d.n}</td></tr>)}</tbody>
                </table>
              </div>
            )}
          </section>

          <div className="an-cols">
            <section className="a-card a-in" style={{ "--i": 6 } as CSSProperties} aria-labelledby="teach-h">
              <h2 id="teach-h">{t("anTeachAgain")}</h2>
              <p className="muted">{t("anTeachAgainSub")}</p>
              {sentences.length === 0 ? <div className="a-empty"><Art name="lotus" /><p>{t("anNoMarks")}</p></div> : (
                <ul className="an-sentences">
                  {sentences.slice(0, SENTENCES).map((s) => (
                    <li key={`${s.c.classCode}/${s.chapterId}/${s.sentenceId}`}>
                      <p lang={s.c.language}>{s.text ? plainText(s.text) : s.sentenceId}</p>
                      <span className="a-meter warn" aria-hidden="true"><i style={{ width: `${(s.learners / most) * 100}%` }} /></span>
                      <small>{t("insFlaggedBy", { n: s.learners })} · {chapterOf(s.c.classCode, s.chapterId)?.title ?? s.chapterId} · {label(s.c)}</small>
                      {s.chapterId && <Link href={`/classes/${s.c.classCode}/chapters/${s.chapterId}?sentence=${s.sentenceId}`}>{t("insFixSentence")}<Icon name="arrow" size={15} /></Link>}
                    </li>
                  ))}
                </ul>
              )}
            </section>
            <section className="a-card a-in" style={{ "--i": 7 } as CSSProperties} aria-labelledby="reach-h">
              <h2 id="reach-h">{t("anReach")}</h2>
              <p className="muted">{t("anReachSub")}</p>
              {reach.length === 0 ? <div className="a-empty"><Art name="book" /><p>{t("anNoReach")}</p></div> : (
                <ul className="a-list">
                  {reach.map((r) => {
                    const chapter = chapterOf(r.classCode, r.chapterId);
                    const cls = data.classes.find((c) => c.classCode === r.classCode);
                    const cover = coverFrom(chapter?.cover) ?? subjectCover(cls?.subject ?? "");
                    return (
                      <li key={`${r.classCode}/${r.chapterId}`}>
                        <span className="a-cover" style={coverVars(cover)} aria-hidden="true"><Art name={cover.art} /></span>
                        <div>
                          <b>{chapter?.title ?? r.chapterId}</b>
                          <span className="a-meter" aria-hidden="true"><i style={{ width: `${r.students ? (r.have / r.students) * 100 : 0}%` }} /></span>
                          <small>{cls ? label(cls) : r.classCode} · {t("reachHave", { have: r.have, n: r.students })}</small>
                        </div>
                      </li>
                    );
                  })}
                </ul>
              )}
            </section>
          </div>

          <section className="a-card table-wrap a-in an-classes" style={{ "--i": 8 } as CSSProperties} aria-labelledby="by-class">
            <h2 id="by-class">{t("byClass")}</h2>
            <table className="people-table an-table">
              <thead>
                <tr>
                  <th scope="col">{t("classColumn")}</th><th scope="col" className="num">{t("studentsPerClass")}</th><th scope="col">{t("publishProgress")}</th>
                  {anyActive && <th scope="col" className="num">{t("statActiveLearners")}</th>}
                  {anyScore && <th scope="col" className="num">{t("quizCorrectAvg")}</th>}
                  <th scope="col" className="num">{t("statQuestions")}</th><th scope="col"><span className="sr-only">{t("open")}</span></th>
                </tr>
              </thead>
              <tbody>
                {paged.visible.map(({ c, i }) => {
                  const score = quizScore(i);
                  const total = c.counts?.chapters ?? 0;
                  const published = c.counts?.published ?? 0;
                  return (
                    <tr key={c.classCode} className={`tone-${classTone(c)}`}>
                      <th scope="row"><span className="swatch" aria-hidden="true" />{c.name}</th>
                      <td className="num" data-label={t("studentsPerClass")}>{c.counts?.students ?? 0}</td>
                      <td data-label={t("publishProgress")}>
                        <span className="a-meter" aria-hidden="true"><i style={{ width: `${total ? (published / total) * 100 : 0}%` }} /></span>
                        <small>{total ? t("publishedOf", { n: published, total }) : t("noChaptersYet")}</small>
                      </td>
                      {anyActive && <td className="num" data-label={t("statActiveLearners")}>{i?.activeLearners ?? "–"}</td>}
                      {anyScore && <td className="num" data-label={t("quizCorrectAvg")}>{score === null ? <span className="muted">{t("notEnough")}</span> : `${score}%`}</td>}
                      <td className="num" data-label={t("statQuestions")}>
                        {i ? <Link href={`/messages?class=${c.classCode}`}>{i.escalatedQuestions.filter((q) => !q.replied).length}<span className="sr-only">: {c.name}</span></Link> : "–"}
                      </td>
                      <td className="num"><Link className="btn small" href={`/classes/${c.classCode}/insights`}>{t("insightsTitle")}<span className="sr-only">: {c.name}</span></Link></td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
            <Pagination label={t("byClass")} page={paged.page} pageSize={PAGE_SIZE} total={shown.length} onPage={paged.setPage} />
            {floor ? <p className="hint">{t("insFloor", { n: floor })}</p> : null}
          </section>
        </>
      )}
    </div>
  );
}
