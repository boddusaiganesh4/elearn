/** What was done on each day, kept on this phone for the Progress screen. Nothing here is sent anywhere. */
import { db, type DayRow } from "../db/db";
import { localDay } from "../lib/srs";

async function change(now: number, fn: (row: DayRow) => void): Promise<void> {
  const day = localDay(now);
  await db.transaction("rw", db.days, async () => {
    const row = (await db.days.get(day)) ?? { day, learn: 0, listen: 0, answers: 0, words: [] };
    fn(row);
    await db.days.put(row);
  });
}

/** Seconds spent, or questions answered (negative when an answer is taken back with "Previous"). */
export function addToDay(add: { learn?: number; listen?: number; answers?: number }, now = Date.now()): Promise<void> {
  return change(now, (row) => {
    row.learn += add.learn ?? 0;
    row.listen += add.listen ?? 0;
    row.answers = Math.max(0, row.answers + (add.answers ?? 0));
  }).catch(() => undefined); // a count for Progress must never stop the lesson
}

export function noteWord(chapterId: string, termId: string, saved: boolean, now = Date.now()): Promise<void> {
  const key = `${chapterId}:${termId}`;
  return change(now, (row) => {
    row.words = saved ? [...new Set([...row.words, key])] : row.words.filter((w) => w !== key);
  }).catch(() => undefined);
}
