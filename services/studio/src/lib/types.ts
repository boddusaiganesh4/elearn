/** Wire types for the studio API (mirrors contracts/openapi/studio-api.yaml). Shared by server and web. */

export type ChapterStatus =
  | "created"
  | "sources_added"
  | "drafting"
  | "draft_ready"
  | "in_review"
  | "approved"
  | "building"
  | "built"
  | "published"
  | "failed";

/** One uploaded file of a chapter. Only the latest one is used for the next draft. */
export type SourceView = {
  sourceId: string;
  latest: boolean;
  /** Absent when the pipeline no longer has the file. */
  filename?: string;
  pages?: number;
  bytes?: number;
  kind?: "pdf" | "png" | "jpg" | "txt";
};

/** What extraction sees on one page: boxes are x, y, width, height as fractions of the page. */
export type PageBlock = { kind: "text" | "heading" | "equation" | "figure"; box: [number, number, number, number]; text?: string };
export type PageLayout = { page: number; width: number; height: number; scanned: boolean; blocks: PageBlock[] };

export type JobView = {
  jobId?: string;
  kind?: "draft" | "build";
  status?: "queued" | "running" | "succeeded" | "failed" | "paused_quota" | "cancelled";
  stage?: string;
  percent?: number;
  resumesAt?: string;
};

/** holderName: the signed-in person holding the lock (absent for the shared token). */
export type LockView = { holder: string; expiresAt: string; holderName?: string };

export type ChapterProject = {
  classCode: string;
  chapterId: string;
  title: string;
  status: ChapterStatus;
  sourceIds: string[];
  draftRevision: number;
  publishedVersion?: number;
  lock?: LockView;
  job?: JobView;
  license?: { name: string; attribution?: string; redistributable: boolean };
  error?: { title: string; detail?: string; code?: string };
  /** Position by the order chapters were added; sent by the class's chapter list only. */
  number?: number;
  /** Which chapter of which of the class's textbooks this is, if it is one. */
  textbook?: { id: string; number: number };
  /** Set on a copy published from another class. It is changed at the original, not here. */
  linkedFrom?: { classCode: string; name?: string };
  /** Cover name (design/covers.ts); absent until the chapter has a file. */
  cover?: string;
  /** For a published chapter: how many of the class's students have this version on their device. */
  delivery?: { have: number; students: number };
};

export type Textbook = { id: string; title: string; chapters: { number: number; title: string }[] };

/** Another class a built chapter can be published to at the same time. */
export type PublishTarget = {
  classCode: string;
  name: string;
  students: number;
  /** It already has this chapter as a copy from here. */
  linked: boolean;
  /** Why it cannot be published to. */
  blocked?: "own_chapter" | "same_textbook_chapter";
};
export type PublishTargets = { students: number; targets: PublishTarget[] };

export type ClassView = {
  classCode: string;
  name: string;
  subject: string;
  grade: number;
  language: string;
  teacherName?: string;
  section?: string;
  textbooks?: { id: string; title: string }[];
  createdAt: string;
  /** Sent by the classes list and the overview only. */
  counts?: ClassCounts;
};

/** `drafting`: the AI is working. `review`: a draft waits for the teacher. `failed`: the last job failed. */
export type ClassCounts = {
  students: number; staff: number; chapters: number; published: number; drafting: number; review: number; failed: number;
  /** Distinct students across the listed classes of the same grade and section. */
  sectionStudents?: number;
  /** Distinct teachers and reviewers across those classes. */
  sectionStaff?: number;
  /** Every chapter of the class's textbooks, plus added chapters that are on no textbook's list. */
  planned?: number;
};

export type OverviewChapter = {
  classCode: string;
  chapterId: string;
  title: string;
  status: ChapterStatus;
  publishedVersion?: number;
  updatedAt: string;
  cover?: string;
};

/** Everything the studio frame and dashboard need, in one call, limited to the classes the person teaches or reviews. */
export type Overview = {
  classes: ClassView[];
  /** Distinct people with the student role across those classes. */
  students: number;
  /** Admins only: people who signed up themselves and wait to be verified. */
  pendingAccounts?: number;
  /** Admins only: contact-page messages not yet marked as handled. */
  newMessages?: number;
  /** Students who joined these classes in the last seven days. */
  newStudents: number;
  /** Distinct teachers and reviewers in those classes, not counting the person asking. */
  collaborators: number;
  chapters: OverviewChapter[];
  /** For each class with something published: how many students have its latest published chapter. */
  reach: { classCode: string; chapterId: string; have: number; students: number }[];
  /** Sentences enough students marked as confusing lately. Never who marked them. */
  flagged: { classCode: string; chapterId: string; sentenceId: string; learners: number; text?: string }[];
  /** Escalated questions with no reply yet, per class (only classes that have some). */
  waitingQuestions: { classCode: string; count: number }[];
  /** Newest first, only from classes the person may change. */
  activity: { at: string; userName: string; action: string; detail: Record<string, unknown>; classCode?: string; chapterId?: string }[];
};

/** Sentence texts of one earlier draft revision (the AI draft or the last published one), for the review canvas diff. */
export type Baseline = { revision: number; sentences: Record<string, { standard: string; simple: string }> };
export type Baselines = { ai?: Baseline; published?: Baseline };

export type Sentence = {
  id: string;
  source: string;
  standard: string;
  simple: string;
  status: "draft" | "flagged" | "verified";
  confidence?: number;
};

/** One page of the uploaded book. */
export type PageMode = "explain" | "short" | "skip";
export type PageInfo = {
  n: number;
  /** The page number printed in the book. */
  label: string;
  title: string;
  mode: PageMode;
  /** English note for the teacher on why the page is short or skipped. */
  reason?: string;
  image?: string;
};

export type Paragraph = {
  id: string;
  /** The page this paragraph was made from. Absent for pasted text. */
  page?: number;
  kind: "heading" | "text" | "list_item" | "equation" | "figure";
  headingLevel?: number;
  equationId?: string;
  figureId?: string;
  sentences: Sentence[];
};

export type Term = {
  id: string;
  en: string;
  localized: string;
  definition: string;
  example: string;
  status: "proposed" | "locked";
  paragraphIds: string[];
};

export type MindNode = {
  id: string;
  parentId: string | null;
  depth: number;
  label: string;
  definition?: string;
  example?: string;
  termId?: string;
  examImportant?: boolean;
  paragraphIds: string[];
};

export type QuizItem = {
  id: string;
  type: "mcq";
  stem: string;
  options: { id: string; text: string; ifChosen?: string }[];
  correctOptionId: string;
  hint: string;
  explanation: string;
  difficulty?: "easy" | "medium" | "hard";
  paragraphIds: string[];
};

export type Flashcard = { id: string; front: string; back: string; termId?: string; paragraphIds: string[] };

export type ComparisonTable = { id: string; title: string; columns: string[]; rows: string[][]; paragraphIds: string[] };

export type QaItem = { id: string; questions: string[]; answer: string; paragraphIds: string[] };

export type Flag = {
  id: string;
  kind: "low_confidence" | "number_mismatch" | "equation_mismatch" | "term_not_locked" | "missing_citation" | "back_translation_diff" | "ocr_uncertain" | "page_check";
  sentenceId?: string;
  paragraphId?: string;
  message: string;
  resolved?: boolean;
};

/** The chapter in English (draft.schema.json "english"): made by the pipeline, checked by the teacher, matched to the items by id. */
export type LessonSpeaker = "teacher" | "student";
export type LessonKind = "signpost" | "explain" | "example" | "wrong_idea" | "correction" | "question" | "answer" | "picture" | "recap" | "bridge";
export type LessonLine = {
  id: string; speaker: LessonSpeaker; kind: LessonKind; text: string; paragraphIds: string[]; pauseAfterMs?: number;
  /** Goes up by one when the teacher asks for the line to be recorded again. */
  take?: number;
  /** Something for the teacher to look at; it blocks approving the lesson until accepted. */
  check?: { reason: "outside_book" | "numbers" | "not_in_chapter" | "uncorrected" | "style"; message: string; accepted?: boolean };
};
export type LessonTopic = {
  id: string; kind: "intro" | "topic" | "closing"; title: string; paragraphIds: string[];
  ideas?: string[]; wrongIdea?: string; example?: string;
  lines: LessonLine[];
  /** The same idea in simpler words, for a student who says they did not understand. */
  again: LessonLine[];
  missing?: { idea: string; line: Pick<LessonLine, "speaker" | "kind" | "text" | "paragraphIds"> }[];
  stale?: boolean;
};
/** The audio lesson of the chapter. It goes out with the chapter only when it is approved on its own. */
export type DraftLesson = { speakers: Record<LessonSpeaker, string>; topics: LessonTopic[]; approvedBy?: string; approvedAt?: string };

export type DraftEnglish = {
  sentences?: { id: string; simple: string }[];
  mindmap?: { id: string; label: string; definition?: string; example?: string }[];
  pages?: { n: number; title: string }[];
  figures?: { id: string; alt: string; longDescription: string }[];
  equations?: { id: string; spoken: string[] }[];
  /** Keys (section:id) whose class-language text changed after their English was written. */
  stale?: string[];
  checked?: boolean;
  glossary?: { id: string; definition: string; example?: string }[];
  summary?: { text: string };
  flashcards?: { id: string; front: string; back: string }[];
  quiz?: { id: string; stem: string; options: { id: string; text: string; ifChosen?: string }[]; hint: string; explanation: string }[];
  qa?: { id: string; questions: string[]; answer: string }[];
  workedExamples?: { id: string; title: string; steps: string[] }[];
  comparisonTables?: { id: string; title: string; columns: string[]; rows: string[][] }[];
};

/** The chapter in one more language: the translated lines by path (lib/translations.ts). */
export type Translation = {
  strings: Record<string, string>;
  /** What each line was made from, to see that the English changed since. */
  from: Record<string, string>;
  flags?: Record<string, string>;
  checked?: boolean;
  checkedBy?: string;
  checkedAt?: string;
};

export type Draft = {
  schemaVersion: "1.0";
  draftId: string;
  chapterId: string;
  revision: number;
  content: {
    schemaVersion: "1.0";
    chapterId: string;
    title: { source: string; target: string };
    sourceLanguage: "en";
    targetLanguage: string;
    paragraphs: Paragraph[];
    equations?: { id: string; latex: string; mathml?: string; spoken: string[] }[];
    figures?: { id: string; file: string; alt: string; longDescription: string }[];
    pages?: PageInfo[];
  };
  glossary: { schemaVersion: "1.0"; chapterId: string; glossaryVersion: number; terms: Term[] };
  study: {
    schemaVersion: "1.0";
    chapterId: string;
    summary: { text: string; paragraphIds: string[] };
    workedExamples?: { id: string; title: string; steps: string[]; paragraphIds: string[] }[];
    flashcards: Flashcard[];
    quiz: QuizItem[];
    comparisonTables?: ComparisonTable[];
  };
  mindmap: { schemaVersion: "1.0"; chapterId: string; nodes: MindNode[] };
  qa: { schemaVersion: "1.0"; chapterId: string; items: QaItem[] };
  flags: Flag[];
  review: { status: "draft" | "in_review" | "approved"; approvedBy?: string; approvedAt?: string };
  english?: DraftEnglish;
  lesson?: DraftLesson;
  translations?: Record<string, Translation>;
};

/** What the learner app opens on. voice: one large button and everything read aloud, for a student who is blind or has low vision. */
export type AppHome = "standard" | "voice";

/**
 * Class insights. Every number that comes from learners is shown only when at least minGroup distinct learners are behind it
 * (privacy floor, plan 5.3); hiddenBelowFloor counts what was held back. No learner id is ever included.
 */
export type Insights = {
  activeLearners: number;
  /** Distinct learners in the period of the same length just before this one. */
  previousActiveLearners?: number;
  /** Students on the class list. Learners are counted by device, so this is not a ceiling for activeLearners. */
  students?: number;
  windowDays?: number;
  /** Distinct learners per day of the window, oldest first. */
  daily?: number[];
  /** Learners per chapter and activity. A number is absent while fewer than minGroup learners are behind it. */
  progress?: { chapterId: string; opened?: number; quizzed?: number; reviewed?: number }[];
  minGroup: number;
  hiddenBelowFloor: number;
  quizzes: {
    quizId: string;
    attempts: number;
    correctRate: number;
    mostChosenWrongOptionId?: string;
    /** That option's share of the wrong answers. */
    mostChosenWrongShare?: number;
    /** Share of attempts per option, only for options at least minGroup learners chose. */
    choices?: { id: string; share: number }[];
    chapterId?: string;
    learners?: number;
    /** Share of attempts (that report it) where the learner asked the tutor first. */
    tutorFirstRate?: number;
    /** From the chapter's latest draft, when the item still exists there. */
    item?: { stem: string; options: { id: string; text: string; ifChosen?: string }[]; correctOptionId: string };
  }[];
  /** "What is confusing": sentences flagged by learners, ranked by how many distinct learners flagged them. */
  flaggedSentences: { sentenceId: string; count: number; chapterId?: string; learners?: number; text?: string }[];
  /** "Who needs help": groups, never names; a quiz answered wrong twice, or a card rated "again" twice, by each learner counted. */
  needHelp: { kind: "quiz" | "flashcard"; chapterId: string; itemId: string; learners: number; label?: string }[];
  escalatedQuestions: { eventId: string; questionText: string; occurredAt: string; replied: boolean; chapterId?: string; paragraphIds?: string[]; replyText?: string }[];
};

export type CommonsTerm = {
  id: string;
  language: string;
  en: string;
  localized: string;
  definition: string;
  example: string;
  subject: string;
  grade: number;
  sharedBy: string;
  sharedAt: string;
  mine: boolean;
  saved: boolean;
  verified: boolean;
  /** Chapters whose latest draft has this term, and how often the translation appears in their text. */
  usage: { chapters: number; occurrences: number };
};

export type CommonsChapter = {
  classCode: string;
  className: string;
  chapterId: string;
  title: string;
  language: string;
  terms: number;
  locked: number;
  /** The caller teaches the class and the draft is in a state that takes edits. */
  canAdd: boolean;
};

export type CommonsCandidate = {
  classCode: string;
  chapterId: string;
  chapterTitle: string;
  termId: string;
  language: string;
  en: string;
  localized: string;
  definition: string;
};

export type Commons = { terms: CommonsTerm[]; chapters: CommonsChapter[]; shareable: CommonsCandidate[] };

export type ProblemBody = {
  type: string;
  title: string;
  status: number;
  detail?: string;
  code?: string;
  retryAfterSeconds?: number;
  errors?: { path: string; message: string }[];
  [k: string]: unknown;
};
