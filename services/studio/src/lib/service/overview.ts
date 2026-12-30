import { and, count, countDistinct, desc, eq, inArray, isNull, min, ne } from "drizzle-orm";
import { db } from "@/db";
import { audit, chapters, classMembers, events, inquiries, replies, users } from "@/db/schema";
import type { Actor } from "@/lib/auth/core";
import { listClasses } from "@/lib/service/classes";
import { coverOfRow } from "@/lib/service/chapters";
import { delivery } from "@/lib/service/downloads";
import { topFlagged } from "@/lib/service/events";
import type { ChapterStatus, Overview } from "@/lib/types";

const ACTIVITY_LIMIT = 20;
const WEEK_MS = 7 * 24 * 3600 * 1000;
/** Sign-ins are noise on a dashboard; the class activity log still has them. */
const QUIET_ACTIONS = ["sign_in", "sign_out"];

/** The same classes the classes list shows this person, plus what they need to act on. */
export async function overview(actor: Actor): Promise<Overview> {
  const list = await listClasses(actor);
  const codes = list.map((c) => c.classCode);
  // People who signed up themselves wait for the admin: show the admin how many.
  const [unverified] = actor.role === "admin"
    ? await db.select({ n: count() }).from(users).where(and(eq(users.approved, false), isNull(users.disabledAt))) : [];
  const [unread] = actor.role === "admin" ? await db.select({ n: count() }).from(inquiries).where(isNull(inquiries.handledAt)) : [];
  const pendingAccounts = {
    ...(unverified?.n ? { pendingAccounts: unverified.n } : {}),
    ...(unread?.n ? { newMessages: unread.n } : {}),
  };
  if (!codes.length) return { classes: list, students: 0, newStudents: 0, collaborators: 0, chapters: [], reach: [], flagged: [], waitingQuestions: [], activity: [], ...pendingAccounts };

  const [students] = await db.select({ n: countDistinct(classMembers.userId) }).from(classMembers)
    .where(and(inArray(classMembers.classCode, codes), eq(classMembers.role, "student")));
  // New this week: the first time the person joined any of these classes was within the last seven days.
  const joined = await db.select({ first: min(classMembers.addedAt) }).from(classMembers)
    .where(and(inArray(classMembers.classCode, codes), eq(classMembers.role, "student"))).groupBy(classMembers.userId);
  const newStudents = joined.filter((j) => j.first && Date.now() - new Date(j.first).getTime() < WEEK_MS).length;
  const [staff] = await db.select({ n: countDistinct(classMembers.userId) }).from(classMembers)
    .where(and(inArray(classMembers.classCode, codes), ne(classMembers.role, "student"), ne(classMembers.userId, actor.userId)));

  const work = await db.select().from(chapters).where(inArray(chapters.classCode, codes)).orderBy(desc(chapters.updatedAt));

  const waiting = await db.select({ classCode: events.classCode, n: count() }).from(events)
    .leftJoin(replies, eq(replies.eventId, events.eventId))
    .where(and(inArray(events.classCode, codes), eq(events.type, "question_escalated"), isNull(replies.eventId)))
    .groupBy(events.classCode);

  // The activity log is for people who may change a class (the same rule as GET /v1/classes/{classCode}/audit).
  const teaches = actor.role === "admin" ? codes : (await db.select({ c: classMembers.classCode }).from(classMembers)
    .where(and(eq(classMembers.userId, actor.userId), eq(classMembers.role, "teacher")))).map((r) => r.c);
  const recent = teaches.length ? await db.select().from(audit).where(inArray(audit.classCode, teaches))
    .orderBy(desc(audit.at)).limit(ACTIVITY_LIMIT * 4) : [];

  const subjects = new Map(list.map((c) => [c.classCode, c.subject]));
  // The latest published chapter of each class, and how many of its students have it.
  const reach: Overview["reach"] = [];
  for (const code of codes) {
    const latest = work.find((c) => c.classCode === code && c.publishedVersion);
    if (latest) reach.push({ classCode: code, chapterId: latest.chapterId, ...(await delivery(code, latest.chapterId, latest.publishedVersion!)) });
  }
  const flagged = await topFlagged(teaches);

  return {
    ...pendingAccounts,
    reach,
    flagged,
    classes: list,
    students: students.n,
    newStudents,
    collaborators: staff.n,
    chapters: work.map((c) => {
      const cover = coverOfRow(c, subjects.get(c.classCode) ?? "");
      return {
        classCode: c.classCode, chapterId: c.chapterId, title: c.title, status: c.status as ChapterStatus,
        ...(c.publishedVersion ? { publishedVersion: c.publishedVersion } : {}), updatedAt: c.updatedAt.toISOString(), ...(cover ? { cover } : {}),
      };
    }),
    waitingQuestions: waiting.map((w) => ({ classCode: w.classCode, count: w.n })),
    activity: recent.filter((a) => !QUIET_ACTIONS.includes(a.action)).slice(0, ACTIVITY_LIMIT).map((a) => ({
      at: a.at.toISOString(), userName: a.userName, action: a.action, detail: a.detail,
      ...(a.classCode ? { classCode: a.classCode } : {}), ...(a.chapterId ? { chapterId: a.chapterId } : {}),
    })),
  };
}
