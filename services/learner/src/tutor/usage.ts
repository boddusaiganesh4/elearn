/**
 * When the learner last asked the tutor, per chapter, for this page session only (memory, never stored or sent).
 * Quiz events carry one derived flag, tutorUsedFirst, so teachers can see whether learners look things up before answering.
 */
const lastAsk = new Map<string, number>();

export function noteTutorAsked(chapterId: string, at = Date.now()): void {
  lastAsk.set(chapterId, at);
}

/** True when the tutor was asked in this chapter at or after `since` (the moment the question was shown). */
export function tutorUsedSince(chapterId: string, since: number): boolean {
  return (lastAsk.get(chapterId) ?? -Infinity) >= since;
}

export const resetTutorUsage = () => lastAsk.clear();
