/** IndexedDB side of spaced repetition (plan 6.1): rate items, load every installed chapter's study data, and back up
 *  or restore progress as a file. No network calls. */
import { db, getJson, type DayRow, type Ease, type PackRow, type ProgressRow, type ReviewKind, type ReviewRow } from "../db/db";
import { itemId, liveIds, localDay, schedule, type SrsOptions } from "../lib/srs";
import type { Glossary, Content, Mindmap, Study } from "../lib/types";
import { cleanMindmap, cleanStudy } from "../lib/cleanIds";
import { addedLanguages, availableLanguages, inLanguage, languageFilePath, readingLanguage, wantedLanguage, type LanguageFile } from "../lib/chapterLanguage";
import { addToDay } from "./activity";

export async function rateItem(chapterId: string, kind: ReviewKind, ref: string, ease: Ease, opts: SrsOptions, now = Date.now()): Promise<ReviewRow> {
  const id = itemId(kind, ref);
  const saved = await db.transaction("rw", db.reviews, async () => {
    const prev = await db.reviews.get([chapterId, id]);
    const card = schedule(prev?.card, ease, now, opts);
    const row: ReviewRow = { chapterId, itemId: id, kind, due: card.due, card, lastEase: ease, reviewedAt: now, introducedOn: prev?.introducedOn ?? localDay(now) };
    await db.reviews.put(row);
    return row;
  });
  await addToDay({ answers: 1 }, now);
  return saved;
}

/** Puts an item's schedule back to what it was before a rating, for "Previous". */
export async function restoreItem(chapterId: string, id: string, prev: ReviewRow | undefined): Promise<void> {
  if (prev) await db.reviews.put(prev);
  else await db.reviews.delete([chapterId, id]);
  await addToDay({ answers: -1 });
}

/** Chapters the student has opened. Only these bring new items into the day's practice. */
export async function openedChapters(): Promise<Set<string>> {
  return new Set((await db.progress.toArray()).filter((p) => p.opened).map((p) => p.chapterId));
}

export interface ChapterStudy {
  pack: PackRow;
  title: string;
  lang: string;
  study: Study;
  mindmap: Mindmap;
  content: Content;
  glossary: Glossary;
  live: Set<string>;
}

/** Each chapter's practice items, in the language that chapter is read in. */
export async function loadStudySets(packs: PackRow[], appLanguage: string): Promise<ChapterStudy[]> {
  const out = await Promise.all(
    packs.map(async (pack) => {
      const [study, mindmap, content, glossary, progress] = await Promise.all([
        getJson<Study>(pack.chapterId, pack.version, "study.json"),
        getJson<Mindmap>(pack.chapterId, pack.version, "mindmap.json"),
        getJson<Content>(pack.chapterId, pack.version, "content.json"),
        getJson<Glossary>(pack.chapterId, pack.version, "glossary.json"),
        db.progress.get(pack.chapterId),
      ]);
      if (!study || !mindmap || !content) return null;
      const stored = { content, study, mindmap, glossary: glossary ?? { terms: [] }, qa: { items: [] } };
      const own = content.targetLanguage;
      const added = addedLanguages(pack.manifest);
      const wanted = wantedLanguage(progress?.language, appLanguage, own);
      const code = readingLanguage(availableLanguages(content, added), wanted, own);
      const file = added.includes(code) && code !== own ? await getJson<LanguageFile>(pack.chapterId, pack.version, languageFilePath(code)) : undefined;
      const text = inLanguage(stored, code, file);
      const lang = text.content.targetLanguage;
      return { pack, title: code === wanted && lang !== "en" ? text.content.title.target : pack.manifest.title, lang, study: cleanStudy(text.study, lang), mindmap: cleanMindmap(text.mindmap, lang), content: text.content, glossary: text.glossary, live: liveIds(study, mindmap) };
    }),
  );
  return out.filter((x): x is ChapterStudy => x !== null);
}

const FORMAT = "alp-progress";

/** Progress and review state as a JSON file the learner can keep or move to another phone. No ids leave the device
 *  unless the learner shares the file. */
export async function exportProgress(): Promise<Blob> {
  const [progress, reviews, days] = await Promise.all([db.progress.toArray(), db.reviews.toArray(), db.days.toArray()]);
  const body = { format: FORMAT, version: 1, exportedAt: new Date().toISOString(), progress, reviews, days };
  return new Blob([JSON.stringify(body)], { type: "application/json" });
}

export class ImportProgressError extends Error {}

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);
const isReview = (r: unknown): r is ReviewRow =>
  isObj(r) && typeof r.chapterId === "string" && typeof r.itemId === "string" && /^(card|quiz|node):/.test(r.itemId) &&
  typeof r.due === "number" && typeof r.reviewedAt === "number" && isObj(r.card) && typeof (r.card as Record<string, unknown>).due === "number";
const isDay = (d: unknown): d is DayRow =>
  isObj(d) && typeof d.day === "string" && typeof d.learn === "number" && typeof d.listen === "number" && typeof d.answers === "number" && Array.isArray(d.words);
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
  // Older backup files have no days. The same day counted on both sides keeps the larger numbers, not their sum.
  const days = Array.isArray(data.days) ? data.days.filter(isDay) : [];
  await db.transaction("rw", db.reviews, db.progress, db.days, async () => {
    for (const d of days) {
      const cur = await db.days.get(d.day);
      await db.days.put(cur ? { day: d.day, learn: Math.max(cur.learn, d.learn), listen: Math.max(cur.listen, d.listen), answers: Math.max(cur.answers, d.answers), words: [...new Set([...cur.words, ...d.words])] } : d);
    }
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
        ...(cur.seen || p.seen ? { seen: [...new Set([...(cur.seen ?? []), ...(p.seen ?? [])])] } : {}),
        ...(cur.mapSeen || p.mapSeen ? { mapSeen: [...new Set([...(cur.mapSeen ?? []), ...(p.mapSeen ?? [])])] } : {}),
        quizDone: cur.quizDone || p.quizDone,
        quizPlace: newer ? p.quizPlace : cur.quizPlace,
        cardsPlace: newer ? p.cardsPlace : cur.cardsPlace,
        lastPractice: newer ? p.lastPractice : cur.lastPractice,
        quizResults: [...results.values()].sort((a, b) => a.at.localeCompare(b.at)),
        flashRatings: { ...cur.flashRatings, ...p.flashRatings },
        savedWords: [...new Set([...cur.savedWords, ...(p.savedWords ?? [])])],
        savedAnswers: [...new Set([...cur.savedAnswers, ...(p.savedAnswers ?? [])])],
      });
    }
  });
  return { reviews: reviews.length, chapters: progress.length };
}
