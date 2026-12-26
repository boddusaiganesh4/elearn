/** What there is to tell the student, built only from data on this phone: Home's practice item and the bell. */
import { useEffect, useState } from "react";
import { db, type ClassRow } from "../db/db";
import { t } from "../i18n";
import type { Published } from "../lib/library";
import { buildQueue, DEFAULT_NEW_PER_DAY, liveKeys, newCandidates } from "../lib/srs";
import { useApp } from "./app";
import { newSince } from "../sync/known";
import { useLive } from "./hooks";
import { loadStudySets, openedChapters } from "./reviews";

export interface ReviewDue {
  n: number;
  min: number;
}

export const reviewTitle = (n: number) => (n === 1 ? t("today.review_one") : t("today.review", { n }));

/** One review item for everything FSRS says is due today, plus today's new items (plan 6.1). */
export function useReviewDue(): ReviewDue | undefined {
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

/** The subjects and chapters the teacher added that the student has not opened. None until the phone has been read. */
export function useNewThings(): { subjects: ClassRow[]; chapters: Published[] } {
  const app = useApp();
  const opened = useLive(async () => [...(await openedChapters())].sort().join("\n"), [], undefined);
  const { known, account } = app.profile;
  if (opened === undefined || !known || known.userId !== account?.userId) return { subjects: [], chapters: [] };
  return newSince(app.classes, known, new Set(opened.split("\n")));
}
