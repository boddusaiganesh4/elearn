import type { Flashcard, GlossaryTerm, QuizItem } from "./types";

/**
 * The words worth another look: those of flashcards last rated "again", and those that appear in a quiz question whose
 * last answer was wrong.
 */
export function wordsToPractise(
  terms: GlossaryTerm[],
  cards: Flashcard[],
  quiz: QuizItem[],
  progress: { flashRatings: Record<string, string>; quizResults: { quizId: string; correct: boolean }[] } | undefined,
): Set<string> {
  const out = new Set<string>();
  if (!progress) return out;
  for (const c of cards) if (c.termId && progress.flashRatings[c.id] === "again") out.add(c.termId);
  const latest = new Map(progress.quizResults.map((r) => [r.quizId, r.correct]));
  for (const q of quiz) {
    if (latest.get(q.id) !== false) continue;
    const text = `${q.stem} ${q.options.map((o) => o.text).join(" ")}`.toLowerCase();
    for (const term of terms) if (text.includes(term.localized.toLowerCase()) || text.includes(term.en.toLowerCase())) out.add(term.id);
  }
  return out;
}
