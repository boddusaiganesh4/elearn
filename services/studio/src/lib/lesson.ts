import { englishState } from "@/lib/english";
import type { Draft, DraftLesson, LessonLine, LessonTopic } from "@/lib/types";

/**
 * The audio lesson: Priya Menon and Ravi talk the chapter through (VOICE-LEARNING-PLAN.md). Pure rules used by both the
 * editor and the server: when a lesson can be made, what is still open, and what a change of the chapter does to it. The
 * pipeline has the same rule for what goes out with the chapter (app/stages/lesson.py, publishable).
 */

export type LineId = string;
type Paragraph = Draft["content"]["paragraphs"][number];

/** The lesson is written from the English, so a class-language chapter needs its English checked first. */
export const lessonReady = (d: Draft): boolean => d.content.targetLanguage === "en" || englishState(d).checked;

export const everyLine = (t: LessonTopic): LessonLine[] => [...t.lines, ...t.again];

export type OpenItem = { topicId: string; lineId?: LineId; kind: "unwritten" | "stale" | "empty" | "check" | "missing" };

/** Everything the teacher still has to do before the lesson can be approved. */
export function openItems(lesson: DraftLesson): OpenItem[] {
  return lesson.topics.flatMap((t) => {
    if (!t.lines.length) return [{ topicId: t.id, kind: "unwritten" as const }];
    const out: OpenItem[] = t.stale ? [{ topicId: t.id, kind: "stale" }] : [];
    for (const l of everyLine(t)) {
      if (!l.text.trim()) out.push({ topicId: t.id, lineId: l.id, kind: "empty" });
      else if (l.check && !l.check.accepted) out.push({ topicId: t.id, lineId: l.id, kind: "check" });
    }
    return [...out, ...(t.missing ?? []).map(() => ({ topicId: t.id, kind: "missing" as const }))];
  });
}

/** The lesson of the draft that will go out with the next build. */
export const lessonApproved = (d: Draft): boolean => !!d.lesson?.approvedBy && !openItems(d.lesson).length;

/** The English each paragraph gives to the lesson: its words, the equation said aloud, the picture described. */
function sources(d: Draft): Map<string, string> {
  const by = <T extends { id: string }>(items: T[] | undefined) => new Map((items ?? []).map((x) => [x.id, x]));
  const [equations, figures] = [by(d.content.equations), by(d.content.figures)];
  const [spoken, described] = [by(d.english?.equations), by(d.english?.figures)];
  const text = (p: Paragraph) => JSON.stringify([
    p.sentences.map((s) => s.source),
    p.equationId ? (spoken.get(p.equationId) ?? equations.get(p.equationId))?.spoken : null,
    p.figureId ? (described.get(p.figureId) ?? figures.get(p.figureId))?.longDescription : null,
  ]);
  return new Map(d.content.paragraphs.map((p) => [p.id, text(p)]));
}

const usedBy = (t: LessonTopic) => new Set([...t.paragraphIds, ...everyLine(t).flatMap((l) => l.paragraphIds)]);
const signature = (l: DraftLesson | undefined) => {
  if (!l) return "";
  const { approvedBy: _by, approvedAt: _at, ...rest } = l;
  return JSON.stringify(rest);
};

/**
 * What a change from `prev` to `next` does to the lesson. A topic whose chapter text changed is out of date, paragraphs that
 * are gone are no longer named, and an approval holds only while nothing changed. `made` names the topics the AI just wrote.
 * Nobody can approve through a save: that is a step of its own (`approve` below).
 */
export function applyLessonRules(prev: Draft, next: Draft, made: string[] = []): Draft {
  if (!next.lesson) return next;
  const out = { ...next, lesson: structuredClone(next.lesson) };
  const lesson = out.lesson;
  const [before, now] = [sources(prev), sources(next)];
  const changed = (id: string) => before.has(id) && before.get(id) !== now.get(id);
  for (const t of lesson.topics) {
    if (t.lines.length && !made.includes(t.id) && [...usedBy(t)].some(changed)) t.stale = true;
    const real = (ids: string[]) => ids.filter((id) => now.has(id));
    t.paragraphIds = real(t.paragraphIds);
    for (const l of [...everyLine(t), ...(t.missing ?? []).map((m) => m.line)]) l.paragraphIds = real(l.paragraphIds);
    if (t.missing && !t.missing.length) delete t.missing;
    if (t.stale === false) delete t.stale;
  }
  const same = signature(prev.lesson) === signature(lesson);
  if (same && prev.lesson?.approvedBy) {
    lesson.approvedBy = prev.lesson.approvedBy;
    lesson.approvedAt = prev.lesson.approvedAt;
  } else {
    delete lesson.approvedBy;
    delete lesson.approvedAt;
  }
  return out;
}

/** The next free id for a line added to a topic; ids of removed lines are not used again while a higher one is there. */
export function nextLineId(t: LessonTopic, part: "lines" | "again"): LineId | null {
  const letter = part === "lines" ? "l" : "a";
  const taken = new Set(t[part].map((l) => l.id));
  const numbers = t[part].map((l) => Number(l.id.slice(-2)));
  for (const n of [Math.max(0, ...numbers) + 1, ...Array.from({ length: 99 }, (_, i) => i + 1)]) {
    const id = `${t.id}.${letter}${String(n).padStart(2, "0")}`;
    if (n <= 99 && !taken.has(id)) return id;
  }
  return null;
}

/** About how long a topic is, in seconds, before it is recorded: people speak about 14 letters a second. */
export const secondsOf = (lines: LessonLine[]): number =>
  lines.reduce((s, l) => s + l.text.length / 14 + (l.pauseAfterMs ?? 0) / 1000, 0);
