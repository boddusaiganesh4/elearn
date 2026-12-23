/**
 * Spaced repetition with FSRS (plan 6.1). Everything runs on the device: card state lives in IndexedDB (db.reviews),
 * the clock is the device clock, and nothing here makes a network call.
 *
 * Items are flashcards ("card:<id>"), quiz questions ("quiz:<id>") and mind-map nodes the learner has tried in the
 * memory test ("node:<id>"). Pure functions take `now` so tests can use a fixed clock.
 */
import { createEmptyCard, fsrs, Rating, type Card, type FSRS, type Grade } from "ts-fsrs";
import type { Ease, ReviewKind, ReviewRow, StoredCard } from "../db/db";
import type { Mindmap, MindNode, Study } from "./types";

export const EASES: Ease[] = ["again", "hard", "good", "easy"];
const GRADE: Record<Ease, Grade> = { again: Rating.Again, hard: Rating.Hard, good: Rating.Good, easy: Rating.Easy };

export interface SrsOptions {
  /** Shorter intervals for younger learners: higher target recall, two-month ceiling. */
  short?: boolean;
}

/** Library defaults (FSRS-6 weights, 1m/10m learning steps) with a school-year ceiling. Fuzz is off so the same
 *  history always gives the same schedule, which keeps tests and support conversations simple. */
const cache = new Map<string, FSRS>();
export function scheduler(opts: SrsOptions = {}): FSRS {
  const k = opts.short ? "short" : "std";
  let f = cache.get(k);
  if (!f) {
    f = fsrs({ request_retention: opts.short ? 0.93 : 0.9, maximum_interval: opts.short ? 60 : 365, enable_fuzz: false });
    cache.set(k, f);
  }
  return f;
}

export function toStored(c: Card): StoredCard {
  return {
    due: c.due.getTime(),
    stability: c.stability,
    difficulty: c.difficulty,
    elapsed_days: c.elapsed_days,
    scheduled_days: c.scheduled_days,
    learning_steps: c.learning_steps,
    reps: c.reps,
    lapses: c.lapses,
    state: c.state as StoredCard["state"],
    ...(c.last_review ? { last_review: c.last_review.getTime() } : {}),
  };
}

export function fromStored(s: StoredCard): Card {
  return { ...s, due: new Date(s.due), last_review: s.last_review === undefined ? undefined : new Date(s.last_review) };
}

/** The next state of an item after a rating. `prev` undefined means a new item. */
export function schedule(prev: StoredCard | undefined, ease: Ease, now: number, opts: SrsOptions = {}): StoredCard {
  const card = prev ? fromStored(prev) : createEmptyCard(new Date(now));
  return toStored(scheduler(opts).next(card, new Date(now), GRADE[ease]).card);
}

/** The chance, 0 to 1, that the item is still remembered now. */
export function recall(stored: StoredCard, now: number, opts: SrsOptions = {}): number {
  return scheduler(opts).get_retrievability(fromStored(stored), new Date(now), false);
}

/** Milliseconds until the item would be due again, for each rating (labels on the rating buttons). */
export function preview(prev: StoredCard | undefined, now: number, opts: SrsOptions = {}): Record<Ease, number> {
  const card = prev ? fromStored(prev) : createEmptyCard(new Date(now));
  const log = scheduler(opts).repeat(card, new Date(now));
  return Object.fromEntries(EASES.map((e) => [e, Math.max(0, log[GRADE[e]].card.due.getTime() - now)])) as Record<Ease, number>;
}

/** Automatic rating for a quiz question: right first time without a hint is Good, right with help is Hard, wrong is Again.
 *  Easy is never inferred; only the learner can say something was easy. */
export function quizEase(correct: boolean, attempts: number, hintsUsed: number): Ease {
  if (!correct) return "again";
  return attempts <= 1 && hintsUsed === 0 ? "good" : "hard";
}

/** Short human interval ("1 minute", "3 days") in the UI language, with correct plurals from Intl. */
export function formatInterval(ms: number, lang: string): string {
  const min = ms / 60_000;
  const [n, unit] =
    min < 60 ? [Math.max(1, Math.round(min)), "minute"] :
    min < 60 * 24 ? [Math.round(min / 60), "hour"] :
    min < 60 * 24 * 30 ? [Math.round(min / 1440), "day"] :
    min < 60 * 24 * 365 ? [Math.round(min / 43_200), "month"] : [Math.round(min / 525_600), "year"];
  try {
    return new Intl.NumberFormat(lang, { style: "unit", unit, unitDisplay: "long" }).format(n);
  } catch {
    return `${n} ${unit}${n === 1 ? "" : "s"}`;
  }
}

/** Local calendar date, so "today" follows the learner's clock and time zone. */
export function localDay(ms: number): string {
  const d = new Date(ms);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

export interface ReviewItem {
  chapterId: string;
  itemId: string;
  kind: ReviewKind;
  /** Id inside the pack (flashcard id, quiz id or node id). */
  ref: string;
}

export const itemId = (kind: ReviewKind, ref: string) => `${kind}:${ref}`;

/** A node can be reviewed only if something on screen lets the learner recall its hidden label. */
export function nodeClue(node: MindNode, nodes: MindNode[]): { path: string[]; clue: string[] } | null {
  const byId = new Map(nodes.map((n) => [n.id, n]));
  const path: string[] = [];
  for (let p = node.parentId ? byId.get(node.parentId) : undefined; p; p = p.parentId ? byId.get(p.parentId) : undefined) path.unshift(p.label);
  const kids = nodes.filter((n) => n.parentId === node.id).map((n) => n.label);
  const clue = node.definition ? [node.definition] : kids.length ? kids : [];
  return node.parentId && clue.length ? { path, clue } : null;
}

/** Items a chapter can contribute as *new* items: flashcards, then quiz questions. Map nodes enter only through the
 *  memory test, so the queue never surprises the learner with them. */
export function newCandidates(chapterId: string, study: Pick<Study, "flashcards" | "quiz">): ReviewItem[] {
  return [
    ...study.flashcards.map((c) => ({ chapterId, kind: "card" as const, ref: c.id, itemId: itemId("card", c.id) })),
    ...study.quiz.map((q) => ({ chapterId, kind: "quiz" as const, ref: q.id, itemId: itemId("quiz", q.id) })),
  ];
}

/** Ids a chapter still has, so rows for items removed by a pack update are skipped instead of shown broken. */
export function liveIds(study: Pick<Study, "flashcards" | "quiz">, mindmap: Mindmap): Set<string> {
  return new Set([
    ...study.flashcards.map((c) => itemId("card", c.id)),
    ...study.quiz.map((q) => itemId("quiz", q.id)),
    ...mindmap.nodes.filter((n) => nodeClue(n, mindmap.nodes)).map((n) => itemId("node", n.id)),
  ]);
}

export const DEFAULT_NEW_PER_DAY = 10;

/**
 * Today's queue: every due item (oldest due first), then new items up to the daily allowance. Chapters take turns
 * so one long chapter does not crowd out the others.
 */
export function buildQueue(
  rows: ReviewRow[],
  candidates: ReviewItem[],
  live: Set<string>,
  now: number,
  newPerDay = DEFAULT_NEW_PER_DAY,
): ReviewItem[] {
  const key = (c: { chapterId: string; itemId: string }) => `${c.chapterId}\u0000${c.itemId}`;
  const seen = new Set(rows.map(key));
  const due = rows
    .filter((r) => r.due <= now && live.has(key(r)))
    .sort((a, b) => a.due - b.due || a.itemId.localeCompare(b.itemId))
    .map(({ chapterId, itemId: id, kind }) => ({ chapterId, itemId: id, kind, ref: id.slice(id.indexOf(":") + 1) }));
  const today = localDay(now);
  const left = Math.max(0, newPerDay - rows.filter((r) => r.introducedOn === today).length);
  const byChapter = new Map<string, ReviewItem[]>();
  for (const c of candidates) if (!seen.has(key(c))) byChapter.set(c.chapterId, [...(byChapter.get(c.chapterId) ?? []), c]);
  const fresh: ReviewItem[] = [];
  const lists = [...byChapter.values()];
  for (let i = 0; fresh.length < left && lists.some((l) => i < l.length); i++) for (const l of lists) if (i < l.length && fresh.length < left) fresh.push(l[i]);
  return [...due, ...fresh];
}

/** How many items fall due between now and `until` (for "next review" on the done screen and the Today card). */
export function dueBetween(rows: ReviewRow[], live: Set<string>, from: number, until: number): number {
  return rows.filter((r) => r.due > from && r.due <= until && live.has(`${r.chapterId}\u0000${r.itemId}`)).length;
}

/** Live keys for buildQueue/dueBetween from per-chapter id sets. */
export function liveKeys(perChapter: Map<string, Set<string>>): Set<string> {
  const out = new Set<string>();
  for (const [ch, ids] of perChapter) for (const id of ids) out.add(`${ch}\u0000${id}`);
  return out;
}
