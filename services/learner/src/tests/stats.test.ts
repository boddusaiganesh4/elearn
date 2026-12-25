import { beforeEach, describe, expect, it } from "vitest";
import { db, type DayRow, type QuizResult } from "../db/db";
import { recall, schedule } from "../lib/srs";
import { calendarWeek, quizTrend, week } from "../lib/stats";
import { addToDay, noteWord } from "../state/activity";
import { exportProgress, importProgress, rateItem } from "../state/reviews";

const NOW = new Date(2026, 0, 10, 12).getTime(); // fixed clock, local noon
const day = (day: string, over: Partial<DayRow> = {}): DayRow => ({ day, learn: 0, listen: 0, answers: 0, words: [], ...over });
const answer = (at: string, correct: boolean): QuizResult => ({ quizId: "q1", correct, at });

beforeEach(async () => {
  await Promise.all([db.days.clear(), db.reviews.clear(), db.progress.clear()]);
});

describe("Progress numbers (UI §9)", () => {
  it("adds up this week only, and counts a saved word once", () => {
    const w = week(
      [
        day("2026-01-04", { learn: 600 }), // the Sunday before: not this week
        day("2026-01-06", { learn: 90, answers: 3, words: ["c:t1"] }),
        day("2026-01-10", { learn: 30, listen: 50, answers: 2, words: ["c:t1", "c:t2"] }),
      ],
      NOW,
    );
    expect([w.minutes, w.listenMinutes, w.answers, w.words]).toEqual([2, 1, 5, 2]);
    expect(w.days.filter((d) => d.studied).map((d) => d.day)).toEqual(["2026-01-06", "2026-01-10"]);
    // Listening inside a chapter is learning too: the longer of the two counts, and a short visit is a minute.
    expect(w.days.map((d) => d.minutes)).toEqual([0, 2, 0, 0, 0, 1, 0]);
  });

  it("shows this week from Monday to Sunday, with the days still to come", () => {
    // 10 January 2026 is a Saturday.
    const w = calendarWeek([day("2026-01-04", { learn: 60 }), day("2026-01-06", { answers: 1 }), day("2026-01-08"), day("2026-01-10", { listen: 5 })], NOW);
    expect(w.map((d) => d.day)).toEqual(["2026-01-05", "2026-01-06", "2026-01-07", "2026-01-08", "2026-01-09", "2026-01-10", "2026-01-11"]);
    expect(w.filter((d) => d.studied).map((d) => d.day)).toEqual(["2026-01-06", "2026-01-10"]);
    expect(w.filter((d) => d.today).map((d) => d.day)).toEqual(["2026-01-10"]);
    expect(w.filter((d) => d.later).map((d) => d.day)).toEqual(["2026-01-11"]);
    // On a Sunday the week is still the one that began on Monday.
    expect(calendarWeek([], new Date(2026, 0, 11, 12).getTime())[0].day).toBe("2026-01-05");
  });

  it("groups quiz answers by day and keeps the latest five days", () => {
    const results = [1, 2, 3, 4, 5, 6].map((d) => answer(new Date(2026, 0, d, 12).toISOString(), d % 2 === 0));
    const trend = quizTrend([...results, answer(new Date(2026, 0, 6, 13).toISOString(), true)]);
    expect(trend.map((t) => t.day)).toEqual(["2026-01-02", "2026-01-03", "2026-01-04", "2026-01-05", "2026-01-06"]);
    expect(trend.at(-1)).toEqual({ day: "2026-01-06", right: 2, total: 2 });
  });

  it("remembers less as time passes", () => {
    const card = schedule(undefined, "good", NOW);
    expect(recall(card, NOW)).toBeGreaterThan(recall(card, NOW + 30 * 86_400_000));
  });

  it("counts answers, takes one back, and forgets a word that is unsaved", async () => {
    await rateItem("c", "card", "f1", "good", {}, NOW);
    await noteWord("c", "t1", true, NOW);
    await noteWord("c", "t1", false, NOW);
    await addToDay({ learn: 10 }, NOW);
    expect(await db.days.get("2026-01-10")).toEqual(day("2026-01-10", { learn: 10, answers: 1 }));
    await addToDay({ answers: -5 }, NOW);
    expect((await db.days.get("2026-01-10"))?.answers).toBe(0);
  });

  it("carries study days in the progress file without counting a day twice", async () => {
    await addToDay({ learn: 100, answers: 4 }, NOW);
    const file = await (await exportProgress()).text();
    await importProgress(file);
    expect(await db.days.get("2026-01-10")).toMatchObject({ learn: 100, answers: 4 });
    await db.days.clear();
    await importProgress(file);
    expect(await db.days.get("2026-01-10")).toMatchObject({ learn: 100, answers: 4 });
  });
});
