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
}

export type Tab = "chapter" | "ask" | "study";

export interface ChapterCtx {
  data: ChapterData;
  level: ReadingLevel;
  setLevel: (l: ReadingLevel) => void;
  tab: Tab;
  setTab: (t: Tab) => void;
  highlight: string | null;
  openParagraph: (paragraphId: string) => void;
  openTerm: (termId: string, trigger?: HTMLElement | null) => void;
  askAbout: (question: string) => void;
  pendingQuestion: { text: string; nonce: number } | null;
  recordQuizResult: (quizId: string, correct: boolean) => void;
  /** The study tool named by the URL, if any. */
  tool: StudyTool | undefined;
  openTool: (tool: StudyTool, params?: Record<string, string | undefined>) => void;
  closeTool: () => void;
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
