"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { t } from "@/i18n";
import { Loading } from "@/components/common";
import { StatCards } from "@/components/StatCards";
import { Breadcrumb, Pagination, ScrollArea, usePaged } from "@/components/ui";
import { get } from "@/lib/web/api";
import { classTone } from "@/lib/web/classTheme";
import { useOverview } from "@/lib/web/overview";
import type { ClassView, Insights } from "@/lib/types";
import "../pages.css";

type Row = { c: ClassView; i: Insights | null };
const PAGE_SIZE = 10;

/** Average across the quizzes the server showed (each already has enough learners behind it), weighted by attempts. */
function quizScore(i: Insights | null): number | null {
  const attempts = i?.quizzes.reduce((n, q) => n + q.attempts, 0) ?? 0;
  return attempts ? Math.round((i!.quizzes.reduce((n, q) => n + q.correctRate * q.attempts, 0) / attempts) * 100) : null;
}

/** One measure, one bar per class, value written at the end of each row. */
function Bars({ title, rows }: { title: string; rows: { key: string; name: string; value: number; max: number; text: string }[] }) {
  return (
    <section className="card" aria-label={title}>
      <h2>{title}</h2>
      <ScrollArea label={title} max={360}>
      <ul className="bar-rows">
        {rows.map((r) => (
          <li key={r.key}>
            <span className="bar-name" title={r.name}>{r.name}</span>
            <span className="meter" aria-hidden="true"><span style={{ width: `${r.max ? (r.value / r.max) * 100 : 0}%` }} /></span>
            <span className="bar-value">{r.text}</span>
          </li>
        ))}
      </ul>
      </ScrollArea>
    </section>
  );
}

export default function Analytics() {
  const { data } = useOverview();
  const [rows, setRows] = useState<Row[] | null>(null);
  const codes = data?.classes.map((c) => c.classCode).join(",");

  useEffect(() => {
    if (!data) return;
    let stale = false;
    void Promise.all(data.classes.map(async (c) => ({ c, i: await get<Insights>(`/v1/classes/${c.classCode}/insights`).catch(() => null) })))
      .then((r) => { if (!stale) setRows(r); });
    return () => { stale = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- reload only when the set of classes changes
  }, [codes]);

  const paged = usePaged(rows ?? [], PAGE_SIZE);

  if (!data || !rows) return <div className="page"><Loading /></div>;
  const sum = (f: (r: Row) => number) => rows.reduce((n, r) => n + f(r), 0);
  const floor = rows.find((r) => r.i)?.i?.minGroup;
  const maxStudents = Math.max(0, ...rows.map((r) => r.c.counts?.students ?? 0));

  return (
    <div className="page analytics-page">
      <Breadcrumb items={[{ label: t("navAnalytics") }]} />
      <header className="page-head hero">
        <div>
          <h1>{t("navAnalytics")}</h1>
          <p className="muted">{t("analyticsHelp")}</p>
        </div>
        <div className="hero-side">
          <StatCards label={t("summary")} stats={[
            { icon: "people", value: sum((r) => r.i?.activeLearners ?? 0), label: t("statActiveLearners") },
            { icon: "chat", value: sum((r) => r.i?.escalatedQuestions.filter((q) => !q.replied).length ?? 0), label: t("statQuestions") },
            { icon: "alert", value: sum((r) => r.i?.flaggedSentences.length ?? 0), label: t("statConfusing") },
            { icon: "clock", value: sum((r) => r.i?.needHelp.length ?? 0), label: t("statStuck") },
          ]} />
        </div>
      </header>

      {rows.length === 0 ? <p className="card">{t("classesEmpty")}</p> : (
        <>
          <div className="dash-grid">
            <Bars title={t("publishProgress")} rows={rows.map(({ c }) => ({
              key: c.classCode, name: c.name, value: c.counts?.published ?? 0, max: c.counts?.chapters ?? 0,
              text: c.counts?.chapters ? t("publishedOf", { n: c.counts.published ?? 0, total: c.counts.chapters }) : t("noChaptersYet"),
            }))} />
            <Bars title={t("studentsPerClass")} rows={rows.map(({ c }) => ({
              key: c.classCode, name: c.name, value: c.counts?.students ?? 0, max: maxStudents, text: String(c.counts?.students ?? 0),
            }))} />
          </div>
          <section className="card table-wrap" aria-labelledby="by-class">
            <h2 id="by-class">{t("byClass")}</h2>
            <table className="people-table an-table">
              <thead>
                <tr>
                  <th scope="col">{t("classColumn")}</th><th scope="col" className="num">{t("statActiveLearners")}</th><th scope="col" className="num">{t("quizCorrectAvg")}</th>
                  <th scope="col" className="num">{t("statQuestions")}</th><th scope="col"><span className="sr-only">{t("open")}</span></th>
                </tr>
              </thead>
              <tbody>
                {paged.visible.map(({ c, i }) => {
                  const score = quizScore(i);
                  return (
                    <tr key={c.classCode} className={`tone-${classTone(c.grade)}`}>
                      <th scope="row"><span className="swatch" aria-hidden="true" />{c.name}</th>
                      <td className="num" data-label={t("statActiveLearners")}>{i?.activeLearners ?? "–"}</td>
                      <td className="num" data-label={t("quizCorrectAvg")}>{score === null ? <span className="muted">{t("notEnough")}</span> : `${score}%`}</td>
                      <td className="num" data-label={t("statQuestions")}>{i ? i.escalatedQuestions.filter((q) => !q.replied).length : "–"}</td>
                      <td className="num"><Link className="btn small" href={`/classes/${c.classCode}/insights`}>{t("insightsTitle")}<span className="sr-only">: {c.name}</span></Link></td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
            <Pagination label={t("byClass")} page={paged.page} pageSize={PAGE_SIZE} total={rows.length} onPage={paged.setPage} />
            {floor ? <p className="hint">{t("insFloor", { n: floor })}</p> : null}
          </section>
        </>
      )}
    </div>
  );
}
