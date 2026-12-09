import type { QuizResult } from "../db/db";

/** Suggested ladder level: one step up when at least 80% of the last 5 quiz answers were right. */
export function suggestLadder(results: QuizResult[], current: number): number {
  const last = [...results].sort((a, b) => a.at.localeCompare(b.at)).slice(-5);
  if (last.length < 5 || current >= 3) return current;
  const rate = last.filter((r) => r.correct).length / last.length;
  return rate >= 0.8 ? current + 1 : current;
}

/** Share of answers about glossary terms that were right, counted at ladder levels 2 and 3 only. */
export function termRecognition(results: QuizResult[]): { correct: number; total: number } {
  const rel = results.filter((r) => r.term && (r.ladder ?? 0) >= 2);
  return { correct: rel.filter((r) => r.correct).length, total: rel.length };
}
