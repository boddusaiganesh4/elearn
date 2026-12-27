import { phoneLang, type Lang } from "../i18n";
import Dexie, { type Table } from "dexie";
import { clearToken } from "../lib/biometric";
import { newLearnerId, nowIso } from "../lib/crypto";
import type { Theme } from "../lib/theme";
import type { AskResponse, ClassIndex, LearnerEvent, Manifest, ReadingLevel, TutorMode } from "../lib/types";

export interface Prefs {
  level: ReadingLevel;
  textSize: 0 | 1 | 2 | 3;
  highContrast: boolean;
  comfort: boolean;
  speed: number;
  ladder: 0 | 1 | 2 | 3;
  /** Reading comfort (plan 4.2). Optional so profiles saved by older versions still load. */
  lineSpacing?: 0 | 1 | 2;
  measure?: 0 | 1 | 2;
  calm?: boolean;
  /** Light or dark; the phone's own setting when not set. */
  theme?: Theme;
  /** Shorter review intervals for younger learners (plan 6.1). */
  srsShort?: boolean;
  /** New review items introduced per day. */
  srsNewPerDay?: number;
  /** One paragraph bright and the rest dimmed while reading. */
  focusRead?: boolean;
  /** Four ratings on a card (Again, Hard, Good, Easy) instead of two. */
  fourChoices?: boolean;
  /** A short vibration on answers; on unless switched off. */
  haptics?: boolean;
}
export interface Profile {
  id: 1;
  learnerId: string;
  displayName?: string;
  /** The one language of the app: menus, chapters and voice screens. */
  uiLang: Lang;
  prefs: Prefs;
  consentSendToTeacher: boolean;
  activeClassCode?: string;
  /** The signed-in student (email and password sign-in). Kept so the app works offline after the first sign-in. */
  account?: import("../api/account").Account;
  /** Set when the server said the session ended; the person signs in again but keeps what is on the phone. */
  sessionExpired?: boolean;
  /** Android app only: the session token lives in the phone's Keystore behind its fingerprint (`account.token` is then empty). */
  fingerprint?: boolean;
  /** The person said "Not now" to the fingerprint offer; Settings still has the switch. */
  fingerprintDeclined?: boolean;
  /** The three tips on a chapter's Learn page were seen or skipped. */
  tipsSeen?: boolean;
  /** The subjects and chapters this student has already come across (sync/known.ts). */
  known?: Known;
}
export interface Known {
  userId: string;
  classes: string[];
  chapters: string[];
}
export interface ClassRow {
  classCode: string;
  name: string;
  language: string;
  index: ClassIndex;
  lastCheckedAt: string;
  etag?: string;
}
export type PackStatus = "installing" | "ready" | "superseded";
export interface PackRow {
  chapterId: string;
  version: number;
  classCode: string;
  imported?: boolean;
  manifest: Manifest;
  contentHash: string;
  status: PackStatus;
  installedAt: string;
  audioReady: boolean;
  /** Folder URL the files come from (from the class index manifestUrl; registry layout v1 or v2, plan 6.12). */
  baseUrl?: string;
}
export interface FileRow {
  chapterId: string;
  version: number;
  path: string;
  data: ArrayBuffer;
  sha256: string;
  size: number;
}
export interface PartialRow {
  chapterId: string;
  version: number;
  path: string;
  data: ArrayBuffer;
}
export interface QuizResult {
  quizId: string;
  correct: boolean;
  at: string;
  ladder?: number;
  term?: boolean;
}
export interface ProgressRow {
  chapterId: string;
  lastParagraph?: string;
  /** Paragraphs that were on the screen long enough to be read. Absent in progress saved by older versions. */
  seen?: string[];
  lastOpenedAt?: string;
  opened: boolean;
  quizResults: QuizResult[];
  flashRatings: Record<string, string>;
  savedWords: string[];
  savedAnswers: string[];
  /** The quiz was finished at least once. */
  quizDone?: boolean;
  /** A quiz left halfway: where it was, the questions of that round, and first tries so far. */
  quizPlace?: { at: number; scores: Record<string, boolean>; queue?: string[]; picked?: Record<string, string> };
  /** Flashcards left halfway: the order they were in and how far it got. */
  cardsPlace?: { ids: string[]; at: number; again: number };
  lastPractice?: "cards" | "quiz";
  /** Mind-map branches looked at. Present (even empty) once the map has been opened. */
  mapSeen?: string[];
  /** Where listening stopped on the voice screens: the part of the lesson and the line. */
  voicePlace?: { part: number; i: number };
  /** The language chosen for this chapter; the setting's default applies until then. */
  /** A language picked for this chapter only. "class" is what older versions wrote for the class language. */
  language?: string;
}
/** A question the learner sent to the teacher, kept so the chat can show it with its reply. */
export interface QuestionRow {
  /** The event id, which the teacher's reply carries too. */
  id: string;
  chapterId: string;
  /** Parts of the chapter attached to the question. */
  paragraphIds?: string[];
  text: string;
  /** waiting: still on this phone; sent: the server has it; failed: the server refused it. */
  status: "waiting" | "sent" | "failed";
  createdAt: string;
  /** The message this one answers. `teacher` says which side of the chat it is on. */
  replyTo?: { id: string; teacher: boolean; text: string };
  /** Not a question: a sentence marked for the teacher, with the reason. */
  note?: string;
}
/** One bubble of the tutor chat. */
export interface ChatMessage {
  id: string;
  role: "learner" | "tutor";
  text: string;
  /** The part of the chapter the learner asked about. */
  quote?: string;
  /** What was really asked, when the bubble says something shorter. */
  question?: string;
  cites?: string[];
  followUps?: string[];
  mode?: TutorMode;
  /** The tutor could not answer: no connection, too many questions, or the tutor is not there. */
  fallback?: "offline" | "busy" | "unavailable";
  /** The answer comes from the chapter. */
  grounded?: boolean;
  /** Written by the tutor just now, not an answer prepared with the chapter. */
  live?: boolean;
  canEscalate?: boolean;
  /** This message was passed on to the teacher. */
  sent?: boolean;
  /** Kept to be asked when the phone is online. */
  saved?: boolean;
}
/** The tutor chat of one chapter. */
export interface ConversationRow {
  chapterId: string;
  messages: ChatMessage[];
  updatedAt: string;
}
export interface OutboxRow {
  eventId: string;
  event: LearnerEvent;
  attempts: number;
  nextTryAt: number;
}
export interface ReplyRow {
  eventId: string;
  /** The class it was polled from. Absent on replies stored before this was kept. */
  classCode?: string;
  text: string;
  repliedAt: string;
  seen: boolean;
  /** The learner tapped "That helped". Stays on the phone. */
  helped?: boolean;
}
export interface AnswerRow {
  answerId: string;
  chapterId: string;
  question: string;
  response: AskResponse;
  createdAt: string;
}
export interface PendingRow {
  id?: number;
  chapterId: string;
  question: string;
  createdAt: string;
}
/** What kind of study item a review row schedules. */
export type ReviewKind = "card" | "quiz" | "node";
export type Ease = "again" | "hard" | "good" | "easy";
/** FSRS card state with dates as epoch milliseconds, so rows survive JSON export and import unchanged. */
export interface StoredCard {
  due: number;
  stability: number;
  difficulty: number;
  elapsed_days: number;
  scheduled_days: number;
  learning_steps: number;
  reps: number;
  lapses: number;
  state: 0 | 1 | 2 | 3;
  last_review?: number;
}
/** One scheduled study item (plan 6.1). itemId is "card:<id>", "quiz:<id>" or "node:<id>". */
export interface ReviewRow {
  chapterId: string;
  itemId: string;
  kind: ReviewKind;
  due: number;
  card: StoredCard;
  lastEase: Ease;
  reviewedAt: number;
  /** Local date (YYYY-MM-DD) the item was first reviewed, for the daily new-item limit. */
  introducedOn: string;
}
/** One day of study on this phone, for the Progress screen. */
export interface DayRow {
  /** Local date, YYYY-MM-DD. */
  day: string;
  /** Seconds. */
  learn: number;
  listen: number;
  /** Cards, quiz questions and map topics answered. */
  answers: number;
  /** Words saved that day, as "chapterId:termId". */
  words: string[];
}
export interface DebugRow {
  id?: number;
  at: string;
  msg: string;
}

class AlpDB extends Dexie {
  profile!: Table<Profile, number>;
  classes!: Table<ClassRow, string>;
  packs!: Table<PackRow, [string, number]>;
  files!: Table<FileRow, [string, number, string]>;
  partials!: Table<PartialRow, [string, number, string]>;
  progress!: Table<ProgressRow, string>;
  outbox!: Table<OutboxRow, string>;
  replies!: Table<ReplyRow, string>;
  answers!: Table<AnswerRow, string>;
  pending!: Table<PendingRow, number>;
  debug!: Table<DebugRow, number>;
  reviews!: Table<ReviewRow, [string, string]>;
  questions!: Table<QuestionRow, string>;
  conversations!: Table<ConversationRow, string>;
  days!: Table<DayRow, string>;

  constructor() {
    super("alp");
    this.version(1).stores({
      profile: "id",
      classes: "classCode",
      packs: "[chapterId+version], chapterId, status",
      files: "[chapterId+version+path], [chapterId+version]",
      partials: "[chapterId+version+path]",
      progress: "chapterId",
      outbox: "eventId, nextTryAt",
      replies: "eventId",
      answers: "answerId, chapterId",
      pending: "++id, chapterId",
      debug: "++id",
    });
    // v2 adds the FSRS review table (plan 6.1); existing data is untouched.
    this.version(2).stores({ reviews: "[chapterId+itemId], chapterId, due" });
    // v3 adds sent questions and tutor chats; existing data is untouched.
    this.version(3).stores({ questions: "id, chapterId", conversations: "chapterId" });
    // v4 adds what was done each day; existing data is untouched.
    this.version(4).stores({ days: "day" });
  }
}

export const db = new AlpDB();

export const DEFAULT_PREFS: Prefs = { level: "standard", textSize: 1, highContrast: false, comfort: false, speed: 1, ladder: 0 };

export async function getProfile(): Promise<Profile> {
  const existing = await db.profile.get(1);
  if (existing) return existing;
  const lang = phoneLang(typeof navigator !== "undefined" ? navigator.language : undefined);
  const fresh: Profile = {
    id: 1,
    learnerId: newLearnerId(),
    uiLang: lang,
    prefs: { ...DEFAULT_PREFS },
    consentSendToTeacher: false,
  };
  await db.profile.put(fresh);
  return fresh;
}

/**
 * One transaction, so two saves at once cannot overwrite each other with a stale copy. Pass only the preferences that
 * changed: the screen's copy of the others may not have caught up with the last change.
 */
export async function updateProfile(patch: Omit<Partial<Profile>, "prefs"> & { prefs?: Partial<Profile["prefs"]> }): Promise<Profile> {
  // Progress joins only for a language change: other callers save the profile inside a transaction of their own.
  return db.transaction("rw", patch.uiLang ? [db.profile, db.progress] : [db.profile], async () => {
    const cur = await getProfile();
    const next = { ...cur, ...patch, prefs: { ...cur.prefs, ...(patch.prefs ?? {}) } };
    await db.profile.put(next);
    // A new app language is for every chapter, also one that had its own choice before.
    if (patch.uiLang && patch.uiLang !== cur.uiLang) await db.progress.toCollection().modify((p) => void delete p.language);
    return next;
  });
}

export async function readyPack(chapterId: string): Promise<PackRow | undefined> {
  const rows = await db.packs.where("chapterId").equals(chapterId).toArray();
  return rows.filter((r) => r.status === "ready").sort((a, b) => b.version - a.version)[0];
}

export async function getFileBytes(chapterId: string, version: number, path: string): Promise<ArrayBuffer | undefined> {
  return (await db.files.get([chapterId, version, path]))?.data;
}

export async function getJson<T>(chapterId: string, version: number, path: string): Promise<T | undefined> {
  const bytes = await getFileBytes(chapterId, version, path);
  return bytes ? (JSON.parse(new TextDecoder().decode(bytes)) as T) : undefined;
}

export async function getProgress(chapterId: string): Promise<ProgressRow> {
  return (
    (await db.progress.get(chapterId)) ?? {
      chapterId,
      opened: false,
      quizResults: [],
      flashRatings: {},
      savedWords: [],
      savedAnswers: [],
    }
  );
}

/** One transaction, so two saves at once cannot overwrite each other with a stale copy. */
export async function updateProgress(chapterId: string, fn: (p: ProgressRow) => void): Promise<ProgressRow> {
  return db.transaction("rw", db.progress, async () => {
    const p = await getProgress(chapterId);
    fn(p);
    await db.progress.put(p);
    return p;
  });
}

export async function logDebug(msg: string): Promise<void> {
  await db.debug.add({ at: nowIso(), msg });
  const count = await db.debug.count();
  if (count > 200) {
    const old = await db.debug.orderBy("id").limit(count - 200).primaryKeys();
    await db.debug.bulkDelete(old);
  }
}

export async function storageUsed(): Promise<Record<string, number>> {
  const out: Record<string, number> = {};
  await db.files.each((f) => {
    const k = `${f.chapterId}@${f.version}`;
    out[k] = (out[k] ?? 0) + f.size;
  });
  return out;
}

/** Takes the downloaded files off the phone and keeps what the student did: progress, saved words, chats and questions. */
export async function deleteDownload(chapterId: string): Promise<void> {
  await db.transaction("rw", [db.packs, db.files, db.partials], async () => {
    await db.packs.where("chapterId").equals(chapterId).delete();
    await db.files.filter((f) => f.chapterId === chapterId).delete();
    await db.partials.filter((f) => f.chapterId === chapterId).delete();
  });
}

/** Cards, quiz scores, saved words, reviews and study days. Chapters, chats and settings stay. */
export async function eraseProgress(): Promise<void> {
  await db.transaction("rw", [db.progress, db.reviews, db.days], () => Promise.all([db.progress.clear(), db.reviews.clear(), db.days.clear()]));
}

export async function eraseEverything(): Promise<void> {
  await clearToken();
  db.close();
  await Dexie.delete("alp");
  try {
    localStorage.clear();
  } catch {
    /* storage may be blocked */
  }
}
