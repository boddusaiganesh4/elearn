import {
  bigint,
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

export type ChapterApproval = { revision: number; approvedByUserId: string; secondReviewerUserId?: string };

export type Role = "admin" | "teacher" | "reviewer";
export type ClassRole = "teacher" | "reviewer";

export const classes = pgTable("studio_classes", {
  classCode: text("class_code").primaryKey(),
  name: text("name").notNull(),
  subject: text("subject").notNull(),
  grade: integer("grade").notNull(),
  language: text("language").notNull(),
  teacherName: text("teacher_name"),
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
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [primaryKey({ columns: [t.classCode, t.chapterId] })],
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
  /** Lower-cased name, unique: people sign in with their name and a passphrase or a passkey. */
  nameKey: text("name_key").notNull().unique(),
  role: text("role").$type<Role>().notNull(),
  passphraseHash: text("passphrase_hash"),
  disabledAt: timestamp("disabled_at", { withTimezone: true }),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const credentials = pgTable(
  "studio_credentials",
  {
    id: text("id").primaryKey(),
    userId: text("user_id").notNull(),
    publicKey: text("public_key").notNull(),
    counter: bigint("counter", { mode: "number" }).notNull().default(0),
    transports: jsonb("transports").$type<string[]>().notNull().default([]),
    label: text("label").notNull(),
    backedUp: boolean("backed_up").notNull().default(false),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    lastUsedAt: timestamp("last_used_at", { withTimezone: true }),
  },
  (t) => [index("studio_credentials_user_idx").on(t.userId)],
);

export const sessions = pgTable("studio_sessions", {
  idHash: text("id_hash").primaryKey(),
  userId: text("user_id").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
});

export const apiTokens = pgTable("studio_api_tokens", {
  tokenHash: text("token_hash").primaryKey(),
  id: text("id").notNull().unique(),
  userId: text("user_id").notNull(),
  label: text("label").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  lastUsedAt: timestamp("last_used_at", { withTimezone: true }),
});

export const invites = pgTable("studio_invites", {
  codeHash: text("code_hash").primaryKey(),
  id: text("id").notNull().unique(),
  role: text("role").$type<Role>().notNull(),
  classCode: text("class_code"),
  classRole: text("class_role").$type<ClassRole>(),
  createdBy: text("created_by").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
  usedBy: text("used_by"),
  usedAt: timestamp("used_at", { withTimezone: true }),
});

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

export const challenges = pgTable("studio_challenges", {
  id: text("id").primaryKey(),
  challenge: text("challenge").notNull(),
  userId: text("user_id"),
  purpose: text("purpose").$type<"register" | "login">().notNull(),
  expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
});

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
