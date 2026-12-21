import Dexie, { type Table } from "dexie";
import { clearToken } from "../lib/biometric";
import { newLearnerId, nowIso } from "../lib/crypto";
import type { AskResponse, ClassIndex, LearnerEvent, Manifest, ReadingLevel } from "../lib/types";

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
  /** Shorter review intervals for younger learners (plan 6.1). */
  srsShort?: boolean;
  /** New review items introduced per day. */
  srsNewPerDay?: number;
}
export interface Profile {
  id: 1;
  learnerId: string;
  displayName?: string;
  uiLang: "en" | "hi";
  prefs: Prefs;
  shareProgress: boolean;
  sharePrompted: boolean;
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
  lastOpenedAt?: string;
  opened: boolean;
  quizResults: QuizResult[];
  flashRatings: Record<string, string>;
  savedWords: string[];
  savedAnswers: string[];
}
export interface OutboxRow {
  eventId: string;
  event: LearnerEvent;
  attempts: number;
  nextTryAt: number;
}
export interface ReplyRow {
  eventId: string;
  text: string;
  repliedAt: string;
  seen: boolean;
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
  }
}

export const db = new AlpDB();

export const DEFAULT_PREFS: Prefs = { level: "standard", textSize: 1, highContrast: false, comfort: false, speed: 1, ladder: 0 };

export async function getProfile(): Promise<Profile> {
  const existing = await db.profile.get(1);
  if (existing) return existing;
  const lang = typeof navigator !== "undefined" && navigator.language?.startsWith("hi") ? "hi" : "en";
  const fresh: Profile = {
    id: 1,
    learnerId: newLearnerId(),
    uiLang: lang,
    prefs: { ...DEFAULT_PREFS },
    shareProgress: false,
    sharePrompted: false,
    consentSendToTeacher: false,
  };
  await db.profile.put(fresh);
  return fresh;
}

/** One transaction, so two saves at once cannot overwrite each other with a stale copy. */
export async function updateProfile(patch: Partial<Profile>): Promise<Profile> {
  return db.transaction("rw", db.profile, async () => {
    const cur = await getProfile();
    const next = { ...cur, ...patch, prefs: { ...cur.prefs, ...(patch.prefs ?? {}) } };
    await db.profile.put(next);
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

export async function updateProgress(chapterId: string, fn: (p: ProgressRow) => void): Promise<ProgressRow> {
  const p = await getProgress(chapterId);
  fn(p);
  await db.progress.put(p);
  return p;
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

export async function deleteChapter(chapterId: string): Promise<void> {
  await db.transaction("rw", [db.packs, db.files, db.partials, db.progress, db.reviews], async () => {
    await db.packs.where("chapterId").equals(chapterId).delete();
    await db.files.filter((f) => f.chapterId === chapterId).delete();
    await db.partials.filter((f) => f.chapterId === chapterId).delete();
    await db.progress.delete(chapterId);
    await db.reviews.where("chapterId").equals(chapterId).delete();
  });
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
