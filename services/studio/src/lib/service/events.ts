import { and, eq, gt, inArray, lt, sql } from "drizzle-orm";
import { db } from "@/db";
import { classes, events, replies } from "@/db/schema";
import { ApiError, fail } from "@/lib/http";
import { env } from "@/lib/env";
import { errorsFor } from "@/lib/schemas";
import { getClassRow } from "@/lib/service/classes";
import type { Insights } from "@/lib/types";

export const MAX_BODY_BYTES = 256 * 1024;

type IncomingEvent = {
  eventId: string;
  type: string;
  classCode: string;
  learnerId: string;
  occurredAt: string;
  chapterId: string;
  chapterVersion: number;
  payload: Record<string, unknown>;
};

export type EventsResult = { accepted: number; duplicates: number; rejected: { eventId: string; reason: string }[] };

/** Read the raw body with the 256 KB cap enforced on what is actually received. */
export async function readEventsBody(req: Request): Promise<unknown> {
  const declared = Number(req.headers.get("content-length") ?? 0);
  if (declared > MAX_BODY_BYTES) throw new ApiError(413, "payload_too_large", "The event batch is larger than 256 KB. Send smaller batches.");
  const text = await req.text();
  if (Buffer.byteLength(text) > MAX_BODY_BYTES) throw new ApiError(413, "payload_too_large", "The event batch is larger than 256 KB. Send smaller batches.");
  try {
    return JSON.parse(text);
  } catch {
    throw fail.validation("The body must be JSON like {\"events\": [...]}.");
  }
}

export async function ingestEvents(body: unknown): Promise<EventsResult> {
  const list = (body as { events?: unknown } | null)?.events;
  if (!Array.isArray(list) || list.length < 1 || list.length > 50) {
    throw fail.validation("events must contain 1 to 50 items.", [{ path: "/events", message: "must contain 1 to 50 items" }]);
  }
  const result: EventsResult = { accepted: 0, duplicates: 0, rejected: [] };
  const knownClasses = new Map<string, boolean>();
  for (const raw of list) {
    const eventId = String((raw as { eventId?: unknown })?.eventId);
    const errs = errorsFor("event.schema.json", raw);
    if (errs.length) {
      result.rejected.push({ eventId, reason: `${errs[0].path} ${errs[0].message}` });
      continue;
    }
    const e = raw as IncomingEvent;
    if (!knownClasses.has(e.classCode)) {
      const [c] = await db.select({ c: classes.classCode }).from(classes).where(eq(classes.classCode, e.classCode));
      knownClasses.set(e.classCode, !!c);
    }
    if (!knownClasses.get(e.classCode)) {
      result.rejected.push({ eventId, reason: "unknown_class" });
      continue;
    }
    const inserted = await db
      .insert(events)
      .values({
        eventId: e.eventId,
        classCode: e.classCode,
        learnerId: e.learnerId,
        type: e.type,
        chapterId: e.chapterId,
        chapterVersion: e.chapterVersion,
        occurredAt: new Date(e.occurredAt),
        payload: e.payload,
      })
      .onConflictDoNothing()
      .returning({ id: events.eventId });
    if (inserted.length) result.accepted++;
    else result.duplicates++;
  }
  return result;
}

// ---- per-IP rate limit for the open events route (fixed window, in memory)
const windows = new Map<string, { start: number; count: number }>();

export function checkRate(ip: string, now = Date.now()) {
  const limit = env().eventsRatePerMin;
  const w = windows.get(ip);
  if (!w || now - w.start >= 60_000) {
    windows.set(ip, { start: now, count: 1 });
    return;
  }
  w.count++;
  if (w.count > limit) {
    const retry = Math.max(1, Math.ceil((w.start + 60_000 - now) / 1000));
    throw new ApiError(429, "quota_exhausted", "Too many uploads from this network. Try again shortly.", { retryAfterSeconds: retry });
  }
}

export const resetRate = () => windows.clear();

// ---- insights

export async function insights(classCode: string): Promise<Insights> {
  await getClassRow(classCode);
  const since = new Date(Date.now() - 14 * 24 * 3600 * 1000);
  const active = await db.execute(sql`
    select count(distinct learner_id)::int as n from studio_events
    where class_code = ${classCode} and occurred_at >= ${since.toISOString()}`);
  const quiz = await db.execute(sql`
    select payload->>'quizId' as quiz_id,
           count(*)::int as attempts,
           avg(case when (payload->>'correct')::boolean then 1.0 else 0.0 end)::float as correct_rate
    from studio_events where class_code = ${classCode} and type = 'quiz_attempted'
    group by 1 order by 1`);
  const wrong = await db.execute(sql`
    select distinct on (quiz_id) quiz_id, option_id from (
      select payload->>'quizId' as quiz_id, payload->>'selectedOptionId' as option_id, count(*) as n
      from studio_events
      where class_code = ${classCode} and type = 'quiz_attempted' and not (payload->>'correct')::boolean
      group by 1, 2) t
    order by quiz_id, n desc, option_id`);
  const flagged = await db.execute(sql`
    select payload->>'sentenceId' as sentence_id, count(*)::int as n
    from studio_events where class_code = ${classCode} and type = 'sentence_flagged'
    group by 1 order by n desc, sentence_id`);
  const asked = await db.execute(sql`
    select e.event_id, e.payload->>'questionText' as question_text, e.occurred_at, (r.event_id is not null) as replied
    from studio_events e left join studio_replies r on r.event_id = e.event_id
    where e.class_code = ${classCode} and e.type = 'question_escalated'
    order by e.occurred_at desc`);

  const wrongBy = new Map((wrong.rows as { quiz_id: string; option_id: string }[]).map((r) => [r.quiz_id, r.option_id]));
  return {
    activeLearners: Number((active.rows[0] as { n: number }).n),
    quizzes: (quiz.rows as { quiz_id: string; attempts: number; correct_rate: number }[]).map((r) => ({
      quizId: r.quiz_id,
      attempts: r.attempts,
      correctRate: Math.round(r.correct_rate * 1000) / 1000,
      ...(wrongBy.has(r.quiz_id) ? { mostChosenWrongOptionId: wrongBy.get(r.quiz_id) } : {}),
    })),
    flaggedSentences: (flagged.rows as { sentence_id: string; n: number }[]).map((r) => ({ sentenceId: r.sentence_id, count: r.n })),
    escalatedQuestions: (asked.rows as { event_id: string; question_text: string; occurred_at: Date | string; replied: boolean }[]).map((r) => ({
      eventId: r.event_id,
      questionText: r.question_text,
      occurredAt: new Date(r.occurred_at).toISOString(),
      replied: r.replied,
    })),
  };
}

// ---- replies

export async function replyToQuestion(classCode: string, eventId: string, body: unknown) {
  await getClassRow(classCode);
  const text = (body as { text?: unknown } | null)?.text;
  if (typeof text !== "string" || !text.trim() || text.length > 1000) {
    throw fail.validation("The reply must be 1 to 1000 characters.", [{ path: "/text", message: "must be 1 to 1000 characters" }]);
  }
  const [ev] = await db
    .select({ id: events.eventId })
    .from(events)
    .where(and(eq(events.eventId, eventId), eq(events.classCode, classCode), eq(events.type, "question_escalated")));
  if (!ev) throw fail.notFound("There is no escalated question with that id in this class.");
  const now = new Date();
  await db
    .insert(replies)
    .values({ eventId, classCode, text: text.trim(), repliedAt: now })
    .onConflictDoUpdate({ target: replies.eventId, set: { text: text.trim(), repliedAt: now } });
}

export async function publicReplies(classCode: string, learnerId: string | null, since: string | null) {
  if (errorsFor("common.schema.json#/$defs/ClassCode", classCode).length) throw fail.notFound("Unknown class.");
  if (!learnerId || errorsFor("common.schema.json#/$defs/LearnerId", learnerId).length) {
    throw fail.validation("learnerId is required and must be 16 hex characters.", [{ path: "learnerId", message: "is required" }]);
  }
  if (since && (errorsFor("common.schema.json#/$defs/Timestamp", since).length || Number.isNaN(Date.parse(since)))) {
    throw fail.validation("since must be an RFC 3339 UTC timestamp.", [{ path: "since", message: "is not a timestamp" }]);
  }
  const conditions = [eq(replies.classCode, classCode), eq(events.learnerId, learnerId)];
  if (since) conditions.push(gt(replies.repliedAt, new Date(since)));
  const rows = await db
    .select({ eventId: replies.eventId, text: replies.text, repliedAt: replies.repliedAt })
    .from(replies)
    .innerJoin(events, eq(events.eventId, replies.eventId))
    .where(and(...conditions))
    .orderBy(replies.repliedAt);
  return { replies: rows.map((r) => ({ eventId: r.eventId, text: r.text, repliedAt: r.repliedAt.toISOString() })) };
}

// ---- retention (events older than 180 days, with their replies)

export async function purgeOldEvents(now = new Date()): Promise<number> {
  const cutoff = new Date(now.getTime() - 180 * 24 * 3600 * 1000);
  const old = await db.select({ id: events.eventId }).from(events).where(lt(events.occurredAt, cutoff));
  if (!old.length) return 0;
  const ids = old.map((o) => o.id);
  await db.delete(replies).where(inArray(replies.eventId, ids));
  await db.delete(events).where(inArray(events.eventId, ids));
  return ids.length;
}
