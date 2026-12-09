import type { ChapterData } from "../state/chapter";
import type { ReadingLevel } from "../lib/types";
import type { AudioItem } from "./AudioProvider";

export function audioLevel(level: ReadingLevel): "standard" | "simple" {
  return level === "simple" ? "simple" : "standard";
}

/** Every sentence of the chapter as an audio item, in reading order. Source level plays the standard text. */
export function buildQueue(data: ChapterData, level: ReadingLevel, fromParagraph?: string): AudioItem[] {
  const lv = audioLevel(level);
  const tracks = new Map((data.audio?.tracks ?? []).map((tr) => [`${tr.sentenceId}|${tr.level}`, tr.file]));
  const items: AudioItem[] = [];
  let started = !fromParagraph;
  for (const p of data.content.paragraphs) {
    if (p.id === fromParagraph) started = true;
    if (!started) continue;
    for (const s of p.sentences) {
      const file = tracks.get(`${s.id}|${lv}`);
      items.push({
        sentenceId: s.id,
        text: s[lv],
        level: lv,
        chapterId: data.pack.chapterId,
        version: data.pack.version,
        file: data.pack.audioReady ? file : undefined,
        lang: data.content.targetLanguage,
      });
    }
  }
  return items;
}

export function sentenceItem(data: ChapterData, level: ReadingLevel, sentenceId: string): AudioItem[] {
  return buildQueue(data, level).filter((i) => i.sentenceId === sentenceId);
}
