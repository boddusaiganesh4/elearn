/** What a student can say while a voice screen is open (VOICE-LEARNING-PLAN.md 3.1 and 3.2). Everything here works on the phone, without the internet. */
import { bare, nativeCommand, nativeNumber, numberBeside, phrases, westernDigits } from "./native";

export interface Where {
  mode: "home" | "subjects" | "chapters" | "player";
  /** A chapter that is on the phone is open. */
  playing: boolean;
  /** It has an audio lesson, so it has topics. */
  lesson: boolean;
  /** The lesson is waiting for the listener's answer. */
  waiting: boolean;
}

export type Command =
  | { do: "explain" | "moreTime" | "answer" | "nextTopic" | "previousTopic" | "whichTopic" | "repeat" }
  | { do: "topic"; n: number }
  | { do: "tutor" | "teacher" | "subjects" | "chapters" | "help" | "fullApp" | "close" | "next" | "previous" | "back" }
  | { do: "restart" | "faster" | "slower" | "pause" | "continue" };

/** Letters and digits of any of the app's languages; the vowel signs of Indian scripts count as part of a letter. */
export const plainWords = (text: string): string => westernDigits(text).toLowerCase().replace(/\u2019/g, "'").replace(/[^\p{L}\p{M}\p{N}\u200c\u200d' ]/gu, " ").replace(/\s+/g, " ").trim();

/** "two" is often heard as "to", "four" as "for". Only used right after the word "chapter" or "topic". */
const NUMBERS: Record<string, number> = Object.fromEntries(
  [["one", "won", "first"], ["two", "to", "too", "second"], ["three", "third", "tree"], ["four", "for", "fourth"], ["five", "fifth"], ["six", "sixth"], ["seven", "seventh"], ["eight", "ate", "eighth"],
    ["nine", "ninth"], ["ten", "tenth"], ["eleven"], ["twelve"], ["thirteen"], ["fourteen"], ["fifteen"], ["sixteen"], ["seventeen"], ["eighteen"], ["nineteen"], ["twenty"]]
    .flatMap((words, i) => words.map((w) => [w, i + 1])),
);
export const numberFrom = (word: string | undefined): number | undefined => (word ? (/^\d+$/.test(word) ? Number(word) : NUMBERS[word]) : undefined);

export function parseCommand(text: string, where: Where): Command | null {
  const t = plainWords(text);
  if (!t) return null;
  const own = nativeCommand(t, where) as Command | null;
  if (own) return own;
  if (where.playing && where.lesson) {
    const topic = numberFrom(t.match(/^(?:open |go to |play )?(?:topic|part)(?: number)? (\w+)$/)?.[1]);
    if (/did ?n.?t (understand|get)|did not (understand|get)|do ?n.?t (understand|get)|do not (understand|get)|not understood|explain|another way|simpler/.test(t)) return { do: "explain" };
    if (where.waiting && /more time|wait|not ready|not yet/.test(t)) return { do: "moreTime" };
    if (where.waiting && /answer|ready|i know/.test(t)) return { do: "answer" };
    if (/next (topic|part)/.test(t)) return { do: "nextTopic" };
    if (/(previous|last) (topic|part)/.test(t)) return { do: "previousTopic" };
    if (topic !== undefined) return { do: "topic", n: topic };
    if (/(which|what) (topic|part)|where am i/.test(t)) return { do: "whichTopic" };
    if (/repeat|say (that|it) again|hear (that|it) again|what did/.test(t)) return { do: "repeat" };
  }
  if (/\btutor\b/.test(t)) return { do: "tutor" };
  if (/\bteacher\b|\brepl(y|ies)\b|\bmessages?\b/.test(t)) return { do: "teacher" };
  if (/^(open |go to |show |back to )?(the |my |all )?(subjects?|subject list)$/.test(t) || /\bsubjects\b/.test(t)) return { do: "subjects" };
  if (/\bchapters\b|chapter list/.test(t)) return { do: "chapters" };
  if (/^help\b|\bhelp me\b|what can i/.test(t)) return { do: "help" };
  if (/full app|standard home|normal app/.test(t)) return { do: "fullApp" };
  if (/^(close|exit|stop listening|home|go home|open home)( it| this| now| the voice| voice)?$/.test(t)) return { do: "close" };
  if (/^(next|go next|move next|open next)\b|\bnext (chapter|subject|one)\b/.test(t)) return { do: "next" };
  if (/\bprevious\b|\blast chapter\b/.test(t)) return { do: "previous" };
  if (/^(back|go back)\b/.test(t)) return { do: "back" };
  if (where.playing) {
    if (/^(start|play|read|begin|hear|listen)( it| this)?( chapter| lesson)? (again|over)|start over|restart|^again$|^repeat|beginning/.test(t)) return { do: "restart" };
    if (/faster|speed up/.test(t)) return { do: "faster" };
    if (/slower|slow down/.test(t)) return { do: "slower" };
    if (/^(pause|stop|wait)\b/.test(t)) return { do: "pause" };
    if (/continue|resume|carry on|^play$|^go on$/.test(t)) return { do: "continue" };
  }
  return null;
}

export interface Named {
  name: string;
  /** Other names it answers to: its English one, when `name` is in another language. */
  also?: string[];
  chapters: { n: number; title: string; also?: string[] }[];
}
export interface Place {
  subject: number;
  /** Absent: the subject itself. */
  chapter?: number;
  name: string;
  /** From 0 to 1: 0.6 and more is opened, less is asked about first. */
  score: number;
}

const SMALL = /^(the|of|and|in|on|to|a|an|our|we|is|are)$/;
const ASKING = /\b(open|play|go|to|the|read|chapter|subject|start|please|i|want|listen|lesson)\b/g;
const near = (a: string, b: string) => a === b || (a.length > 3 && b.length > 3 && (a.startsWith(b.slice(0, 4)) || b.startsWith(a.slice(0, 4))));

/** "Open chapter 4" (in the subject that is open) or a subject or chapter by its name, even when only part of it was heard. */
export function findPlace(text: string, subjects: Named[], current: number): Place | null {
  const said = plainWords(text);
  const number = numberFrom(said.match(/\bchapter(?: number)? (\w+)/)?.[1]) ?? numberBeside(said, "chapter");
  const here = subjects[current];
  if (number && here) {
    const chapter = here.chapters.findIndex((c) => c.n === number);
    if (chapter >= 0) return { subject: current, chapter, name: here.chapters[chapter].title, score: 1 };
    if (/\bchapter(?: number)? \d+$/.test(said)) return null;
  }
  const asking = new Set((phrases()?.asking ?? []).map(bare));
  const want = said.replace(ASKING, " ").split(" ").filter((w) => w.length > 1 && !asking.has(bare(w)) && nativeNumber(w) === undefined);
  let best: Place | null = null;
  const rate = (name: string, place: Omit<Place, "score" | "name">, shown = name) => {
    const have = plainWords(name).split(" ").filter((w) => !SMALL.test(w));
    const wanted = want.filter((w) => !SMALL.test(w));
    if (!wanted.length || !have.length) return;
    const same = wanted.filter((w) => have.some((h) => near(h, w))).length;
    const score = Math.min(1, (same / wanted.length) * 0.75 + (same / have.length) * 0.25);
    if (score && (!best || score > best.score)) best = { ...place, score, name: shown };
  };
  subjects.forEach((s, subject) => {
    for (const name of [s.name, ...(s.also ?? [])]) {
      rate(name, { subject }, s.name);
      if (/math/i.test(name)) rate("maths", { subject }, s.name);
    }
    s.chapters.forEach((c, chapter) => [c.title, ...(c.also ?? [])].forEach((title) => rate(title, { subject, chapter }, c.title)));
  });
  return best;
}
