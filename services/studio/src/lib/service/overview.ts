import { and, count, countDistinct, desc, eq, inArray, isNull, ne } from "drizzle-orm";
import { db } from "@/db";
import { audit, chapters, classMembers, events, replies } from "@/db/schema";
import type { Actor } from "@/lib/auth/core";
import { listClasses } from "@/lib/service/classes";
import type { ChapterStatus, Overview } from "@/lib/types";

const ACTIVITY_LIMIT = 8;
/** Sign-ins are noise on a dashboard; the class activity log still has them. */
const QUIET_ACTIONS = ["sign_in", "sign_out"];

/** The same classes the classes list shows this person, plus what they need to act on. */
export async function overview(actor: Actor): Promise<Overview> {
  const list = await listClasses(actor);
  const codes = list.map((c) => c.classCode);
  if (!codes.length) return { classes: list, students: 0, collaborators: 0, chapters: [], waitingQuestions: [], activity: [] };

  const [students] = await db.select({ n: countDistinct(classMembers.userId) }).from(classMembers)
    .where(and(inArray(classMembers.classCode, codes), eq(classMembers.role, "student")));
  const [staff] = await db.select({ n: countDistinct(classMembers.userId) }).from(classMembers)
    .where(and(inArray(classMembers.classCode, codes), ne(classMembers.role, "student"), ne(classMembers.userId, actor.userId)));

  const work = await db.select({
    classCode: chapters.classCode, chapterId: chapters.chapterId, title: chapters.title,
    status: chapters.status, publishedVersion: chapters.publishedVersion, updatedAt: chapters.updatedAt,
  }).from(chapters).where(inArray(chapters.classCode, codes)).orderBy(desc(chapters.updatedAt));

  const waiting = await db.select({ classCode: events.classCode, n: count() }).from(events)
    .leftJoin(replies, eq(replies.eventId, events.eventId))
    .where(and(inArray(events.classCode, codes), eq(events.type, "question_escalated"), isNull(replies.eventId)))
    .groupBy(events.classCode);

  // The activity log is for people who may change a class (the same rule as GET /v1/classes/{classCode}/audit).
  const teaches = actor.role === "admin" ? codes : (await db.select({ c: classMembers.classCode }).from(classMembers)
    .where(and(eq(classMembers.userId, actor.userId), eq(classMembers.role, "teacher")))).map((r) => r.c);
  const recent = teaches.length ? await db.select().from(audit).where(inArray(audit.classCode, teaches))
    .orderBy(desc(audit.at)).limit(ACTIVITY_LIMIT * 4) : [];

  return {
    classes: list,
    students: students.n,
    collaborators: staff.n,
    chapters: work.map((c) => ({
      classCode: c.classCode, chapterId: c.chapterId, title: c.title, status: c.status as ChapterStatus,
      ...(c.publishedVersion ? { publishedVersion: c.publishedVersion } : {}), updatedAt: c.updatedAt.toISOString(),
    })),
    waitingQuestions: waiting.map((w) => ({ classCode: w.classCode, count: w.n })),
    activity: recent.filter((a) => !QUIET_ACTIONS.includes(a.action)).slice(0, ACTIVITY_LIMIT).map((a) => ({
      at: a.at.toISOString(), userName: a.userName, action: a.action, detail: a.detail,
      ...(a.classCode ? { classCode: a.classCode } : {}), ...(a.chapterId ? { chapterId: a.chapterId } : {}),
    })),
  };
}
