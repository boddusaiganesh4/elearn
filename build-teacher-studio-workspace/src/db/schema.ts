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
