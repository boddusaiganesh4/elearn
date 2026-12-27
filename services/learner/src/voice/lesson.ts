/**
 * What there is to hear in a chapter: the audio lesson its teacher approved, or else the chapter read sentence by sentence.
 * Both follow the app language, and are in English where the chapter does not have that language.
 */
import { getJson, readyPack, type PackRow } from "../db/db";
import { addedLanguages, availableLanguages, inLanguage, languageFilePath, readingLanguage, type ChapterText, type LanguageFile } from "../lib/chapterLanguage";
import type { AudioIndex, Content, Glossary, Manifest, Mindmap, Qa, ReadingLevel, Study } from "../lib/types";
import { stripMarkers } from "../tutor/search";
import type { Speaker } from "./faces";

/** media/lesson.json in English, media/lesson.<code>.json in another language (contracts/schemas/lesson.schema.json). */
export interface LessonFile {
  speakers: Record<Speaker, string>;
  topics: { id: string; kind: string; title: string; lines: LessonLine[]; again: LessonLine[] }[];
}
interface LessonLine {
  id: string;
  speaker: Speaker;
  kind: string;
  text: string;
  pauseAfterMs?: number;
  file: string;
  durationMs: number;
}

export interface Line {
  text: string;
  who?: Speaker;
  /** Silence after the line, in seconds, for the listener to answer. */
  pause: number;
  /** The recording and its length in seconds. Absent: the phone's own voice reads it. */
  file?: string;
  seconds: number;
}
export interface Part {
  title: string;
  lines: Line[];
  /** The same idea in simpler words. */
  again: Line[];
}
export interface Listening {
  chapterId: string;
  version: number;
  /** With an audio lesson there are topics, and two people talk. */
  lesson: boolean;
  /** The language of the lines. */
  lang: string;
  names: Record<Speaker, string>;
  parts: Part[];
  minutes: number;
}

export const LESSON_FILE = "media/lesson.json";
const hasFile = (manifest: Manifest, path: string): boolean => manifest.files.some((f) => f.path === path);
export const hasLesson = (manifest: Manifest): boolean => hasFile(manifest, LESSON_FILE);
/** The lesson of one language. */
export const lessonFile = (lang: string): string => (lang === "en" ? LESSON_FILE : `media/lesson.${lang}.json`);
export const hasLessonIn = (manifest: Manifest, lang: string): boolean => hasFile(manifest, lessonFile(lang));

/** How long the phone's voice needs for this, roughly. */
export const guessSeconds = (text: string): number => (text.match(/\S+/g) ?? []).reduce((n, w) => n + 0.15 + w.length * 0.058, 0.2);
/** One long sentence is easier to follow, and to find again, than none: only the marks of the text itself are taken out. */
const clean = (text: string): string => stripMarkers(text).replace(/\s+/g, " ").trim();

const recorded = (l: LessonLine): Line => ({ text: clean(l.text), who: l.speaker, pause: (l.pauseAfterMs ?? 0) / 1000, file: l.file, seconds: l.durationMs / 1000 });

/**
 * The chapter in `lang`, one line for each sentence: the class language, or else the English of the book. `audio`: the
 * recorded sentences on the phone, which are in the class language.
 */
export function chapterLines(content: Content, level: ReadingLevel, audio?: AudioIndex, lang = "en"): Line[] {
  const inClassLanguage = content.targetLanguage === lang;
  const simple = level === "simple";
  const equations = new Map((inClassLanguage ? content.equations : content.english?.equations)?.map((e) => [e.id, e.spoken]));
  const figures = new Map((inClassLanguage ? content.figures : content.english?.figures)?.map((f) => [f.id, f.longDescription || f.alt]));
  const clips = new Map(inClassLanguage ? audio?.tracks.filter((x) => x.level === (simple ? "simple" : "standard")).map((x) => [x.sentenceId, x]) : []);
  const lines: Line[] = [];
  const add = (raw: string | undefined, clip?: { file: string; durationMs: number }) => {
    const text = clean(raw ?? "");
    if (text) lines.push({ text, pause: 0, file: clip?.file, seconds: clip ? clip.durationMs / 1000 : guessSeconds(text) });
  };
  for (const p of content.paragraphs) {
    const spoken = p.equationId ? equations.get(p.equationId) : undefined;
    if (spoken?.length) {
      spoken.forEach((s) => add(s));
      continue;
    }
    for (const s of p.sentences) {
      if (inClassLanguage) add(simple ? s.simple : s.standard, clips.get(s.id));
      else add((simple && s.sourceSimple) || s.source);
    }
    if (p.figureId) add(figures.get(p.figureId));
  }
  return lines;
}

const minutesOf = (parts: Part[]): number => Math.max(1, Math.round(parts.reduce((n, p) => n + p.lines.reduce((m, l) => m + l.seconds + l.pause, 0), 0) / 60));

export function fromLesson(pack: Pick<PackRow, "chapterId" | "version">, file: LessonFile, lang = "en"): Listening {
  const parts = file.topics.map((x) => ({ title: x.title, lines: x.lines.map(recorded), again: x.again.map(recorded) })).filter((p) => p.lines.length);
  return { chapterId: pack.chapterId, version: pack.version, lesson: true, lang, names: file.speakers, parts, minutes: minutesOf(parts) };
}

/** Null when the chapter is not on the phone. */
export async function loadListening(chapterId: string, level: ReadingLevel, appLanguage = "en"): Promise<Listening | null> {
  const pack = await readyPack(chapterId);
  if (!pack) return null;
  const json = <T,>(path: string) => getJson<T>(chapterId, pack.version, path);
  // Without its recordings a lesson has no voices, so the chapter itself is read instead.
  if (pack.audioReady && hasLesson(pack.manifest)) {
    const lang = hasLessonIn(pack.manifest, appLanguage) ? appLanguage : "en";
    const lesson = await json<LessonFile>(lessonFile(lang));
    if (lesson?.topics?.length) return fromLesson(pack, lesson, lang);
  }
  const content = await json<Content>("content.json");
  if (!content) return null;
  const added = addedLanguages(pack.manifest);
  const code = readingLanguage(availableLanguages(content, added), appLanguage, content.targetLanguage);
  let read = content;
  if (code !== content.targetLanguage && added.includes(code)) {
    const [glossary, study, mindmap, qa, file] = await Promise.all([json<Glossary>("glossary.json"), json<Study>("study.json"), json<Mindmap>("mindmap.json"), json<Qa>("qa.json"), json<LanguageFile>(languageFilePath(code))]);
    if (glossary && study && mindmap && qa && file) read = inLanguage({ content, glossary, study, mindmap, qa } satisfies ChapterText, code, file).content;
  }
  // The recorded sentences belong to the class language only.
  const audio = pack.audioReady && read === content ? await json<AudioIndex>("audio.json") : undefined;
  const lang = read.targetLanguage === code ? code : "en";
  const lines = chapterLines(read, level, audio, lang);
  const parts = [{ title: lang === "en" ? read.title.source : read.title.target, lines, again: [] }];
  return { chapterId, version: pack.version, lesson: false, lang, names: { teacher: "", student: "" }, parts, minutes: minutesOf(parts) };
}
