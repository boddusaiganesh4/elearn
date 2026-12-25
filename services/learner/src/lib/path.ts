/**
 * The four steps of a chapter (Read, Mind map, Flashcards, Quiz), worked out from what is stored on the phone. Nothing is
 * locked: the next step is a suggestion.
 */
import type { ProgressRow } from "../db/db";
import { paragraphsRead } from "./progress";
import type { Content, Mindmap, Study } from "./types";

export const STEP_IDS = ["read", "map", "cards", "quiz"] as const;
export type StepId = (typeof STEP_IDS)[number];

export interface Step {
  id: StepId;
  done: boolean;
  /** Parts (or book pages) read, cards known or quiz questions answered correctly. */
  count: number;
  total: number;
  /** Reading is counted in the pages of the book. */
  pages?: boolean;
}

/** Practice left halfway. */
export interface Place {
  id: "cards" | "quiz";
  at: number;
  total: number;
}

export interface PathState {
  steps: Step[];
  next?: StepId;
  resume?: Place;
}

export function chapterSteps(content: Content, study: Study, mindmap: Mindmap, progress: ProgressRow | undefined): PathState {
  const ids = content.paragraphs.map((p) => p.id);
  const read = paragraphsRead(progress, ids);
  const seen = new Set(ids.filter((id) => read.has(id)));
  const all = ids.length > 0 && seen.size === ids.length;
  /** A page counts when everything made from it was read; a page the teacher left out counts at the end. */
  const pagesRead = content.pages?.filter((x) => {
    const mine = content.paragraphs.filter((p) => p.page === x.n);
    return mine.length ? mine.every((p) => seen.has(p.id)) : all;
  }).length;
  const branches = mindmap.nodes.filter((n) => n.depth === 1).length;
  const ratings = progress?.flashRatings ?? {};
  const results = progress?.quizResults ?? [];
  const tried = new Set(results.map((r) => r.quizId));
  const steps: Step[] = [
    { id: "read", count: pagesRead ?? seen.size, total: content.pages?.length ?? ids.length, pages: !!content.pages, done: all },
    { id: "map", count: progress?.mapSeen?.length ?? 0, total: mindmap.nodes.length, done: !!progress?.mapSeen && progress.mapSeen.length >= Math.min(2, branches) },
    {
      id: "cards",
      count: study.flashcards.filter((c) => ratings[c.id] && ratings[c.id] !== "again").length,
      total: study.flashcards.length,
      done: study.flashcards.length > 0 && study.flashcards.every((c) => ratings[c.id]),
    },
    {
      id: "quiz",
      count: study.quiz.filter((q) => results.some((r) => r.quizId === q.id && r.correct)).length,
      total: study.quiz.length,
      done: study.quiz.length > 0 && (!!progress?.quizDone || study.quiz.every((q) => tried.has(q.id))),
    },
  ];

  const places: Record<Place["id"], Place> = {
    cards: { id: "cards", at: progress?.cardsPlace?.at ?? 0, total: progress?.cardsPlace?.ids.length ?? 0 },
    quiz: { id: "quiz", at: progress?.quizPlace?.at ?? 0, total: progress?.quizPlace?.queue?.length ?? study.quiz.length },
  };
  // The one used last comes first.
  const resume = [progress?.lastPractice, "cards", "quiz"]
    .map((k) => (k ? places[k as Place["id"]] : undefined))
    .find((p) => p && p.at > 0 && p.at < p.total);

  return { steps, next: steps.find((s) => !s.done && s.total > 0)?.id, resume };
}
