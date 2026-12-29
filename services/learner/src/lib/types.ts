// Types mirror contracts/schemas/*.schema.json (consumers parse leniently).
export type ReadingLevel = "source" | "standard" | "simple";
export type TutorLevel = "standard" | "simple";
export type TutorMode = "new_to_this" | "guided_hints" | "exam_revision" | "check_understanding";

export interface ManifestFile {
  path: string;
  sha256: string;
  bytes: number;
  role: "client" | "server";
}
export interface Manifest {
  schemaVersion: string;
  chapterId: string;
  version: number;
  createdAt: string;
  title: string;
  sourceLanguage: "en";
  targetLanguage: string;
  glossaryVersion: number;
  contentHash: string;
  files: ManifestFile[];
  license: { name: string; attribution?: string; redistributable: boolean };
  changelog?: string;
}

export interface Sentence {
  id: string;
  source: string;
  standard: string;
  simple: string;
  /** Simple English, when the pack carries checked English (content.english). */
  sourceSimple?: string;
  status: "draft" | "flagged" | "verified";
  confidence?: number;
}
/** One page of the uploaded book. */
export interface PageInfo {
  n: number;
  /** The page number printed in the book. */
  label: string;
  title: string;
  mode: "explain" | "short" | "skip";
  image?: string;
}
export interface Paragraph {
  id: string;
  /** The page this paragraph was made from. */
  page?: number;
  kind: "heading" | "text" | "list_item" | "equation" | "figure";
  headingLevel?: number;
  equationId?: string;
  figureId?: string;
  sentences: Sentence[];
}
export interface Equation {
  id: string;
  latex: string;
  mathml?: string;
  spoken: string[];
}
export interface Figure {
  id: string;
  file: string;
  alt: string;
  longDescription: string;
}
export interface Content {
  /** Present (even empty) only when the teacher has checked the English of the whole chapter. */
  english?: { pages?: { n: number; title: string }[]; figures?: { id: string; alt: string; longDescription: string }[]; equations?: { id: string; spoken: string[] }[] };
  chapterId: string;
  title: { source: string; target: string };
  targetLanguage: string;
  paragraphs: Paragraph[];
  equations?: Equation[];
  figures?: Figure[];
  pages?: PageInfo[];
}
export interface GlossaryTerm {
  id: string;
  en: string;
  localized: string;
  definition: string;
  example: string;
  status: "proposed" | "locked";
  paragraphIds: string[];
}
export interface Glossary {
  english?: { terms: { id: string; definition: string; example?: string }[] };
  terms: GlossaryTerm[];
}
export interface QuizOption {
  id: string;
  text: string;
  ifChosen?: string;
}
export interface QuizItem {
  id: string;
  type: "mcq";
  stem: string;
  options: QuizOption[];
  correctOptionId: string;
  hint: string;
  explanation: string;
  difficulty?: "easy" | "medium" | "hard";
  paragraphIds: string[];
}
export interface Flashcard {
  id: string;
  front: string;
  back: string;
  termId?: string;
  paragraphIds: string[];
}
export interface ComparisonTable {
  id: string;
  title: string;
  columns: string[];
  rows: string[][];
  paragraphIds: string[];
}
export interface WorkedExample {
  id: string;
  title: string;
  steps: string[];
  paragraphIds: string[];
}
export interface Study {
  english?: {
    summary: { text: string };
    flashcards: { id: string; front: string; back: string }[];
    quiz: { id: string; stem: string; hint: string; explanation: string; options: { id: string; text: string; ifChosen?: string }[] }[];
    workedExamples?: { id: string; title: string; steps: string[] }[];
    comparisonTables?: { id: string; title: string; columns: string[]; rows: string[][] }[];
  };
  summary: { text: string; paragraphIds: string[] };
  workedExamples?: WorkedExample[];
  flashcards: Flashcard[];
  quiz: QuizItem[];
  comparisonTables?: ComparisonTable[];
}
export interface MindNode {
  id: string;
  parentId: string | null;
  depth: number;
  label: string;
  definition?: string;
  example?: string;
  termId?: string;
  examImportant?: boolean;
  paragraphIds: string[];
}
export interface Mindmap {
  english?: { nodes: { id: string; label: string; definition?: string; example?: string }[] };
  nodes: MindNode[];
}
export interface QaItem {
  id: string;
  questions: string[];
  answer: string;
  paragraphIds: string[];
}
export interface Qa {
  english?: { items: { id: string; questions: string[]; answer: string }[] };
  items: QaItem[];
}
export interface AudioTrack {
  sentenceId: string;
  level: "standard" | "simple";
  file: string;
  durationMs: number;
}
export interface AudioIndex {
  tracks: AudioTrack[];
}

/** A textbook of a class with its whole chapter list, published or not. */
export interface Textbook {
  id: string;
  title: string;
  chapters: { number: number; title: string }[];
}
export interface ClassChapter {
  textbookId?: string;
  /** The chapter's number in its textbook. */
  number?: number;
  /** The teacher asked for it to be shown as new. */
  announce?: boolean;
  /** The published pack has an audio lesson, so the voice screens can play it. */
  audioLesson?: boolean;
  /** The cover the teacher's website shows for this chapter ("science/atom/1", design/covers.ts). */
  cover?: string;
  /** The languages besides English, with the chapter's title in each (set by the registry). `title` is English. */
  languages?: { language: string; title: string; audioLesson?: boolean }[];
  chapterId: string;
  title: string;
  version: number;
  manifestUrl: string;
  publishedAt: string;
  clientBytes: number;
  changelog?: string;
}
export interface ClassIndex {
  section?: string;
  textbooks?: Textbook[];
  classCode: string;
  name: string;
  subject: string;
  grade: number;
  language: string;
  teacherName?: string;
  chapters: ClassChapter[];
}

export interface AskResponse {
  answerId: string;
  grounded: boolean;
  answer: string;
  paragraphIds: string[];
  followUps?: string[];
  canEscalate: boolean;
}

export type EventType =
  | "chapter_opened"
  | "quiz_attempted"
  | "flashcard_reviewed"
  | "word_saved"
  | "sentence_flagged"
  | "question_escalated";

export interface LearnerEvent {
  eventId: string;
  type: EventType;
  classCode: string;
  learnerId: string;
  occurredAt: string;
  chapterId: string;
  chapterVersion: number;
  payload: Record<string, unknown>;
}

export interface Problem {
  type?: string;
  title: string;
  status: number;
  detail?: string;
  code?: string;
  retryAfterSeconds?: number;
}
