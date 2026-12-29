import {
  boolean,
  index,
  integer,
  jsonb,
  pgTable,
  primaryKey,
  text,
  timestamp,
} from "drizzle-orm/pg-core";

export type LicenseInfo = { name: string; attribution?: string; redistributable: boolean };

export type JobMirror = {
  jobId: string;
  kind: "draft" | "build";
  status: "queued" | "running" | "succeeded" | "failed" | "paused_quota" | "cancelled";
  stage: string;
  percent: number;
  resumesAt?: string;
};

export type ChapterError = { title: string; detail?: string; code?: string };

export type ChapterApproval = { revision: number; approvedByUserId: string };

/** admin: runs the school's accounts. teacher/reviewer: staff in the studio. student: uses the learner app only. */
export type Role = "admin" | "teacher" | "reviewer" | "student";
export type ClassRole = "teacher" | "reviewer" | "student";

export const classes = pgTable("studio_classes", {
  classCode: text("class_code").primaryKey(),
  name: text("name").notNull(),
  subject: text("subject").notNull(),
  grade: integer("grade").notNull(),
  language: text("language").notNull(),
  teacherName: text("teacher_name"),
  /** Section of the grade ("A"). Classes with the same grade and section are one class to a student. */
  section: text("section"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const chapters = pgTable(
  "studio_chapters",
  {
    classCode: text("class_code").notNull(),
    chapterId: text("chapter_id").notNull(),
    title: text("title").notNull(),
    status: text("status").notNull().default("created"),
    sourceIds: jsonb("source_ids").$type<string[]>().notNull().default([]),
    draftRevision: integer("draft_revision").notNull().default(0),
    publishedVersion: integer("published_version"),
    license: jsonb("license").$type<LicenseInfo>().notNull(),
    job: jsonb("job").$type<JobMirror | null>(),
    error: jsonb("error").$type<ChapterError | null>(),
    nonce: integer("nonce").notNull().default(0),
    buildVersion: integer("build_version"),
    /** The revision the pipeline wrote (the AI draft); the review canvas diffs against it. */
    aiRevision: integer("ai_revision"),
    /** The draft revision of the last published pack, for "what changed since last publish". */
    publishedRevision: integer("published_revision"),
    /** Who approved, as account ids (the draft's review object only holds names). Null in shared-token mode. */
    approval: jsonb("approval").$type<ChapterApproval | null>(),
    /** Which chapter of which textbook this is, if it is one. */
    textbookId: text("textbook_id"),
    textbookNumber: integer("textbook_number"),
    /** A copy published from another class: that class's code. Copies have no draft; they are changed at the original. */
    linkedFrom: text("linked_from"),
    /** The chapter's cover ("science/atom/1", design/covers.ts), picked at random when its first file is uploaded. */
    cover: text("cover"),
    /** For "Chapter n" on the class board. Chapters older than this column share the upgrade time. */
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [primaryKey({ columns: [t.classCode, t.chapterId] })],
);

export const textbooks = pgTable(
  "studio_textbooks",
  {
    classCode: text("class_code").notNull(),
    id: text("id").notNull(),
    title: text("title").notNull(),
    /** The book's chapter list, including chapters not published yet. */
    chapters: jsonb("chapters").$type<{ number: number; title: string }[]>().notNull().default([]),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [primaryKey({ columns: [t.classCode, t.id] })],
);

/** Which signed-in people have a published chapter on a device, and the newest version they have. For the teacher's count. */
export const downloads = pgTable(
  "studio_downloads",
  {
    classCode: text("class_code").notNull(),
    chapterId: text("chapter_id").notNull(),
    userId: text("user_id").notNull(),
    version: integer("version").notNull(),
    at: timestamp("at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [primaryKey({ columns: [t.classCode, t.chapterId, t.userId] })],
);

export const drafts = pgTable(
  "studio_drafts",
  {
    classCode: text("class_code").notNull(),
    chapterId: text("chapter_id").notNull(),
    revision: integer("revision").notNull(),
    body: jsonb("body").$type<Record<string, unknown>>().notNull(),
    savedAt: timestamp("saved_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [primaryKey({ columns: [t.classCode, t.chapterId, t.revision] })],
);

export const locks = pgTable(
  "studio_locks",
  {
    classCode: text("class_code").notNull(),
    chapterId: text("chapter_id").notNull(),
    holder: text("holder").notNull(),
    userId: text("user_id"),
    userName: text("user_name"),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
  },
  (t) => [primaryKey({ columns: [t.classCode, t.chapterId] })],
);

export const events = pgTable(
  "studio_events",
  {
    eventId: text("event_id").primaryKey(),
    classCode: text("class_code").notNull(),
    learnerId: text("learner_id").notNull(),
    type: text("type").notNull(),
    chapterId: text("chapter_id").notNull(),
    chapterVersion: integer("chapter_version").notNull(),
    occurredAt: timestamp("occurred_at", { withTimezone: true }).notNull(),
    payload: jsonb("payload").$type<Record<string, unknown>>().notNull(),
    receivedAt: timestamp("received_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index("studio_events_class_idx").on(t.classCode, t.type),
    index("studio_events_learner_idx").on(t.classCode, t.learnerId),
  ],
);

export const replies = pgTable("studio_replies", {
  eventId: text("event_id").primaryKey(),
  classCode: text("class_code").notNull(),
  text: text("text").notNull(),
  repliedAt: timestamp("replied_at", { withTimezone: true }).notNull().defaultNow(),
  seen: boolean("seen").notNull().default(false),
});

// ------------------------------------------------------------------ accounts (plan 6.2)

export const users = pgTable("studio_users", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  /** Lower-cased, unique: people sign in with their email address and a password. */
  email: text("email").notNull().unique(),
  role: text("role").$type<Role>().notNull(),
  passwordHash: text("password_hash"),
  /** Set when an admin or teacher chose the password: the person must pick their own at next sign-in. */
  mustChangePassword: boolean("must_change_password").notNull().default(false),
  /** False for someone who signed up themselves, until the school admin verifies them: they cannot create or join a class. */
  approved: boolean("approved").notNull().default(true),
  /** False when nobody has proved they own the address (signed up by typing it). */
  emailVerified: boolean("email_verified").notNull().default(true),
  /** The school they named when signing up. */
  school: text("school"),
  /** What a student's learner app opens on, chosen by their teachers. "voice" is for a student who is blind or has low vision, so keep it private. */
  home: text("home").$type<"standard" | "voice">().notNull().default("standard"),
  disabledAt: timestamp("disabled_at", { withTimezone: true }),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const sessions = pgTable("studio_sessions", {
  idHash: text("id_hash").primaryKey(),
  userId: text("user_id").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
});

/** Forgot-password links (OWASP): random, single use, short-lived; only the SHA-256 of the token is stored. */
export const passwordResets = pgTable(
  "studio_password_resets",
  {
    tokenHash: text("token_hash").primaryKey(),
    userId: text("user_id").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    usedAt: timestamp("used_at", { withTimezone: true }),
  },
  (t) => [index("studio_password_resets_user_idx").on(t.userId)],
);

export const classMembers = pgTable(
  "studio_class_members",
  {
    classCode: text("class_code").notNull(),
    userId: text("user_id").notNull(),
    role: text("role").$type<ClassRole>().notNull(),
    addedAt: timestamp("added_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [primaryKey({ columns: [t.classCode, t.userId] }), index("studio_class_members_user_idx").on(t.userId)],
);

export const audit = pgTable(
  "studio_audit",
  {
    id: text("id").primaryKey(),
    at: timestamp("at", { withTimezone: true }).notNull().defaultNow(),
    userId: text("user_id").notNull(),
    userName: text("user_name").notNull(),
    action: text("action").notNull(),
    classCode: text("class_code"),
    chapterId: text("chapter_id"),
    detail: jsonb("detail").$type<Record<string, unknown>>().notNull().default({}),
  },
  (t) => [index("studio_audit_class_idx").on(t.classCode, t.at), index("studio_audit_at_idx").on(t.at)],
);

/** Google or Microsoft accounts that may sign in as a person. `subject` is the provider's own id for them, never the email. */
export const identities = pgTable(
  "studio_identities",
  {
    provider: text("provider").$type<"google" | "microsoft">().notNull(),
    subject: text("subject").notNull(),
    userId: text("user_id").notNull(),
    email: text("email").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [primaryKey({ columns: [t.provider, t.subject] }), index("studio_identities_user_idx").on(t.userId)],
);

/**
 * Short-lived state of a Google or Microsoft sign-in: "flow" while the person is at the provider, "signup" while a new
 * person fills in the rest of the form. Only the SHA-256 of the secret in their cookie is stored.
 */
export const authFlows = pgTable("studio_auth_flows", {
  idHash: text("id_hash").primaryKey(),
  kind: text("kind").$type<"flow" | "signup" | "app">().notNull(),
  data: jsonb("data").$type<Record<string, unknown>>().notNull(),
  expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
});

/**
 * Glossary Commons: locked glossary terms that teachers chose to share with the rest of the school's studio. A row is a
 * copy of the term as it was when shared, so later edits to the chapter do not change what others see. No student data.
 */
export const commonsTerms = pgTable(
  "studio_commons_terms",
  {
    id: text("id").primaryKey(),
    /** language + English + translation, normalised: the same term is shared once. */
    key: text("key").notNull().unique(),
    language: text("language").notNull(),
    en: text("en").notNull(),
    localized: text("localized").notNull(),
    definition: text("definition").notNull(),
    example: text("example").notNull().default(""),
    subject: text("subject").notNull(),
    grade: integer("grade").notNull(),
    userId: text("user_id").notNull(),
    userName: text("user_name").notNull(),
    sharedAt: timestamp("shared_at", { withTimezone: true }).notNull().defaultNow(),
    /** Set when a school admin has checked the term. */
    verifiedAt: timestamp("verified_at", { withTimezone: true }),
  },
);

/** Shared terms a person bookmarked for themselves. */
export const commonsSaves = pgTable(
  "studio_commons_saves",
  {
    userId: text("user_id").notNull(),
    termId: text("term_id").notNull(),
  },
  (t) => [primaryKey({ columns: [t.userId, t.termId] })],
);

/** Messages sent from the public contact page. Admins read and clear them. */
export const inquiries = pgTable("studio_inquiries", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  email: text("email").notNull(),
  school: text("school"),
  topic: text("topic").notNull(),
  message: text("message").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  handledAt: timestamp("handled_at", { withTimezone: true }),
});
