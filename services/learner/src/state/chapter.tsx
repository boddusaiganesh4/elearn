import { createContext, useContext } from "react";
import type { PackRow } from "../db/db";
import type { AudioIndex, Content, Glossary, GlossaryTerm, Mindmap, Qa, ReadingLevel, Study } from "../lib/types";
import type { SearchIndex } from "../tutor/search";
import type { StudyTool } from "./router";

export interface ChapterData {
  pack: PackRow;
  content: Content;
  glossary: Glossary;
  study: Study;
  mindmap: Mindmap;
  qa: Qa;
  audio: AudioIndex | undefined;
  terms: Map<string, GlossaryTerm>;
  index: SearchIndex;
  classCode: string;
  /** The language the chapter above is in. */
  language: string;
  classLanguage: string;
  /** Every language this chapter can be read in. */
  languages: string[];
  /** The wanted language, when the chapter does not have it. */
  missing: string | undefined;
  /** The teacher added checked English. */
  hasEnglish: boolean;
}

/** The three places of a chapter. "chapter" is shown as Read and "study" as Learn. */
export type Tab = "chapter" | "ask" | "study";

export interface ChapterCtx {
  data: ChapterData;
  level: ReadingLevel;
  setLevel: (l: ReadingLevel) => void;
  /** Changes the lesson's language, keeping the place and the progress. */
  setLanguage: (language: string) => void;
  tab: Tab;
  setTab: (t: Tab) => void;
  highlight: string | null;
  openParagraph: (paragraphId: string) => void;
  /** Shows paragraphs in a panel over the current screen, so the place is not lost. */
  peek: (paragraphIds: string | string[]) => void;
  openTerm: (termId: string, trigger?: HTMLElement | null) => void;
  /** Opens Ask with this part of the chapter quoted above the question box. */
  askAbout: (quote: string) => void;
  pendingQuote: { text: string; nonce: number } | null;
  recordQuizResult: (quizId: string, correct: boolean) => void;
  /** The study tool named by the URL, if any. */
  tool: StudyTool | undefined;
  openTool: (tool: StudyTool, params?: Record<string, string | undefined>) => void;
  closeTool: () => void;
  /** Flashcards asked for the saved words only (?only=saved), or for the words that went wrong (?only=practise). */
  only: "saved" | "practise" | undefined;
  /** Mind-map node named by the URL (?node=). */
  nodeParam: string | undefined;
  setNodeParam: (nodeId: string | undefined) => void;
}

export const ChapterContext = createContext<ChapterCtx | null>(null);

export function useChapter(): ChapterCtx {
  const v = useContext(ChapterContext);
  if (!v) throw new Error("ChapterContext missing");
  return v;
}
