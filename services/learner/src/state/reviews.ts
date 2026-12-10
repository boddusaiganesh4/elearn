/** IndexedDB side of spaced repetition (plan 6.1): rate items, load every installed chapter's study data, and back up
 *  or restore progress as a file. No network calls. */
import { db, getJson, type Ease, type PackRow, type ProgressRow, type ReviewKind, type ReviewRow } from "../db/db";
import { itemId, liveIds, localDay, schedule, type SrsOptions } from "../lib/srs";
import type { Content, Mindmap, Study } from "../lib/types";

export async function rateItem(chapterId: string, kind: ReviewKind, ref: string, ease: Ease, opts: SrsOptions, now = Date.now()): Promise<ReviewRow> {
  const id = itemId(kind, ref);
  return db.transaction("rw", db.reviews, async () => {
    const prev = await db.reviews.get([chapterId, id]);
    const card = schedule(prev?.card, ease, now, opts);
    const row: ReviewRow = { chapterId, itemId: id, kind, due: card.due, card, lastEase: ease, reviewedAt: now, introducedOn: prev?.introducedOn ?? localDay(now) };
    await db.reviews.put(row);
    return row;
  });
}

export interface ChapterStudy {
  pack: PackRow;
  title: string;
  lang: string;
  study: Study;
  mindmap: Mindmap;
  content: Content;
  live: Set<string>;
}

export async function loadStudySets(packs: PackRow[]): Promise<ChapterStudy[]> {
  const out = await Promise.all(
    packs.map(async (pack) => {
      const [study, mindmap, content] = await Promise.all([
        getJson<Study>(pack.chapterId, pack.version, "study.json"),
        getJson<Mindmap>(pack.chapterId, pack.version, "mindmap.json"),
        getJson<Content>(pack.chapterId, pack.version, "content.json"),
      ]);
      if (!study || !mindmap || !content) return null;
      return { pack, title: pack.manifest.title, lang: pack.manifest.targetLanguage, study, mindmap, content, live: liveIds(study, mindmap) };
    }),
  );
  return out.filter((x): x is ChapterStudy => x !== null);
}

const FORMAT = "alp-progress";

/** Progress and review state as a JSON file the learner can keep or move to another phone. No ids leave the device
 *  unless the learner shares the file. */
export async function exportProgress(): Promise<Blob> {
  const [progress, reviews] = await Promise.all([db.progress.toArray(), db.reviews.toArray()]);
  const body = { format: FORMAT, version: 1, exportedAt: new Date().toISOString(), progress, reviews };
  return new Blob([JSON.stringify(body)], { type: "application/json" });
}

export class ImportProgressError extends Error {}

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);
const isReview = (r: unknown): r is ReviewRow =>
  isObj(r) && typeof r.chapterId === "string" && typeof r.itemId === "string" && /^(card|quiz|node):/.test(r.itemId) &&
  typeof r.due === "number" && typeof r.reviewedAt === "number" && isObj(r.card) && typeof (r.card as Record<string, unknown>).due === "number";
const isProgress = (p: unknown): p is ProgressRow => isObj(p) && typeof p.chapterId === "string" && Array.isArray(p.quizResults) && isObj(p.flashRatings);

/** Merges a backup into this device: the newer review of each item wins; lists are combined without duplicates. */
export async function importProgress(text: string): Promise<{ reviews: number; chapters: number }> {
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch {
    throw new ImportProgressError("not json");
  }
  if (!isObj(data) || data.format !== FORMAT || data.version !== 1 || !Array.isArray(data.reviews) || !Array.isArray(data.progress)) throw new ImportProgressError("wrong format");
  const reviews = data.reviews.filter(isReview);
  const progress = data.progress.filter(isProgress);
  await db.transaction("rw", db.reviews, db.progress, async () => {
    for (const r of reviews) {
      const cur = await db.reviews.get([r.chapterId, r.itemId]);
      if (!cur || cur.reviewedAt < r.reviewedAt) await db.reviews.put({ ...r, kind: r.itemId.split(":")[0] as ReviewKind, introducedOn: cur?.introducedOn && cur.introducedOn < r.introducedOn ? cur.introducedOn : r.introducedOn });
    }
    for (const p of progress) {
      const cur = await db.progress.get(p.chapterId);
      if (!cur) {
        await db.progress.put({ ...p, savedWords: p.savedWords ?? [], savedAnswers: p.savedAnswers ?? [], opened: !!p.opened });
        continue;
      }
      const results = new Map([...cur.quizResults, ...p.quizResults].map((r) => [`${r.quizId}@${r.at}`, r]));
      const newer = (p.lastOpenedAt ?? "") > (cur.lastOpenedAt ?? "");
      await db.progress.put({
        ...cur,
        opened: cur.opened || !!p.opened,
        lastOpenedAt: newer ? p.lastOpenedAt : cur.lastOpenedAt,
        lastParagraph: newer ? p.lastParagraph : cur.lastParagraph,
        quizResults: [...results.values()].sort((a, b) => a.at.localeCompare(b.at)),
        flashRatings: { ...cur.flashRatings, ...p.flashRatings },
        savedWords: [...new Set([...cur.savedWords, ...(p.savedWords ?? [])])],
        savedAnswers: [...new Set([...cur.savedAnswers, ...(p.savedAnswers ?? [])])],
      });
    }
  });
  return { reviews: reviews.length, chapters: progress.length };
}
