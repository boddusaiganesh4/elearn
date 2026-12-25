/** What the Progress screen works out from what is stored on the phone (UI §9). Pure, so a fixed clock can test it. */
import type { DayRow, QuizResult } from "../db/db";
import { localDay } from "./srs";

/** The last seven local days, oldest first, ending today. */
export function lastSevenDays(now: number): string[] {
  const d = new Date(now);
  return Array.from({ length: 7 }, (_, i) => localDay(new Date(d.getFullYear(), d.getMonth(), d.getDate() - 6 + i, 12).getTime()));
}

export interface Week {
  learnMinutes: number;
  listenMinutes: number;
  answers: number;
  words: number;
  /** Which of the seven days had any study. */
  days: { day: string; studied: boolean }[];
}

export function week(rows: DayRow[], now: number): Week {
  const byDay = new Map(rows.map((r) => [r.day, r]));
  const days = lastSevenDays(now);
  const mine = days.flatMap((d) => byDay.get(d) ?? []);
  const sum = (f: (r: DayRow) => number) => mine.reduce((n, r) => n + f(r), 0);
  // Anything over zero shows as at least a minute, so a short visit is not reported as nothing.
  const minutes = (s: number) => (s ? Math.max(1, Math.round(s / 60)) : 0);
  return {
    learnMinutes: minutes(sum((r) => r.learn)),
    listenMinutes: minutes(sum((r) => r.listen)),
    answers: sum((r) => r.answers),
    words: new Set(mine.flatMap((r) => r.words)).size,
    days: days.map((day) => {
      const r = byDay.get(day);
      return { day, studied: !!r && r.learn + r.listen + r.answers > 0 };
    }),
  };
}

/** This calendar week, Monday to Sunday. */
export function calendarWeek(rows: DayRow[], now: number): { day: string; studied: boolean; today: boolean; later: boolean }[] {
  const d = new Date(now);
  const today = localDay(now);
  const studied = new Set(rows.filter((r) => r.learn + r.listen + r.answers > 0).map((r) => r.day));
  return Array.from({ length: 7 }, (_, i) => {
    const day = localDay(new Date(d.getFullYear(), d.getMonth(), d.getDate() - ((d.getDay() + 6) % 7) + i, 12).getTime());
    return { day, studied: studied.has(day), today: day === today, later: day > today };
  });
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
