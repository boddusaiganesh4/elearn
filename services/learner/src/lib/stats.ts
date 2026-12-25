/** What the Progress screen works out from what is stored on the phone (UI §9). Pure, so a fixed clock can test it. */
import type { DayRow, QuizResult } from "../db/db";
import { localDay } from "./srs";

export interface Day {
  day: string;
  studied: boolean;
  /** Learning, or only listening. */
  minutes: number;
  today: boolean;
  later: boolean;
}

/** Anything over zero shows as at least a minute, so a short visit is not reported as nothing. */
const minutes = (seconds: number) => (seconds ? Math.max(1, Math.round(seconds / 60)) : 0);
/** Listening inside a chapter is counted as learning too, so the two are not added up. */
const seconds = (r: DayRow) => Math.max(r.learn, r.listen);

/** This calendar week, Monday to Sunday. */
export function calendarWeek(rows: DayRow[], now: number): Day[] {
  const d = new Date(now);
  const today = localDay(now);
  const byDay = new Map(rows.map((r) => [r.day, r]));
  return Array.from({ length: 7 }, (_, i) => {
    const day = localDay(new Date(d.getFullYear(), d.getMonth(), d.getDate() - ((d.getDay() + 6) % 7) + i, 12).getTime());
    const r = byDay.get(day);
    return { day, studied: !!r && seconds(r) + r.answers > 0, minutes: r ? minutes(seconds(r)) : 0, today: day === today, later: day > today };
  });
}

export interface Week {
  minutes: number;
  listenMinutes: number;
  answers: number;
  words: number;
  days: Day[];
}

export function week(rows: DayRow[], now: number): Week {
  const days = calendarWeek(rows, now);
  const mine = rows.filter((r) => days.some((d) => d.day === r.day));
  return {
    minutes: minutes(mine.reduce((n, r) => n + seconds(r), 0)),
    listenMinutes: minutes(mine.reduce((n, r) => n + r.listen, 0)),
    answers: mine.reduce((n, r) => n + r.answers, 0),
    words: new Set(mine.flatMap((r) => r.words)).size,
    days,
  };
}

/** Quiz answers per day, the latest `keep` days that had any. */
export function quizTrend(results: QuizResult[], keep = 5): { day: string; right: number; total: number }[] {
  const byDay = new Map<string, { right: number; total: number }>();
  for (const r of results) {
    const day = localDay(Date.parse(r.at));
    const at = byDay.get(day) ?? { right: 0, total: 0 };
    byDay.set(day, { right: at.right + (r.correct ? 1 : 0), total: at.total + 1 });
  }
  return [...byDay.entries()].sort(([a], [b]) => a.localeCompare(b)).slice(-keep).map(([day, v]) => ({ day, ...v }));
}
