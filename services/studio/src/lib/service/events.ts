import { and, count, eq, gt, inArray, lt, sql } from "drizzle-orm";
import { db } from "@/db";
import { chapters, classes, classMembers, events, replies } from "@/db/schema";
import { ApiError, fail } from "@/lib/http";
import { env } from "@/lib/env";
import { errorsFor } from "@/lib/schemas";
import { getClassRow } from "@/lib/service/classes";
import { latestDraft } from "@/lib/service/draft";
import type { Draft, Insights, Overview } from "@/lib/types";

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

type Row = Record<string, unknown>;
const rows = <T>(r: { rows: unknown[] }) => r.rows as T[];
const HELP_WINDOW_DAYS = 14;
const PERIODS = [7, 14, 30, 90];
const DAY_MS = 24 * 3600 * 1000;

/** The `days` query parameter of the insights route. Absent means all time, with the last 14 days for activity and help. */
export function parseDays(raw: string | null): number | undefined {
  if (raw === null || raw === "") return undefined;
  const n = Number(raw);
  if (!PERIODS.includes(n)) throw fail.validation(`days must be one of ${PERIODS.join(", ")}.`, [{ path: "days", message: "is not an allowed period" }]);
  return n;
}

/** A copy published from another class has no draft: its text is the original's. */
async function textDraft(classCode: string, chapterId: string): Promise<Draft | null> {
  const [row] = await db.select({ from: chapters.linkedFrom }).from(chapters).where(and(eq(chapters.classCode, classCode), eq(chapters.chapterId, chapterId)));
  return latestDraft(row?.from ?? classCode, chapterId);
}

/** The latest draft of each chapter, loaded once, for labels and sentence text. */
function draftCache(classCode: string) {
  const cache = new Map<string, Promise<Draft | null>>();
  return (chapterId: string) => {
    if (!cache.has(chapterId)) cache.set(chapterId, textDraft(classCode, chapterId).catch(() => null));
    return cache.get(chapterId)!;
  };
}

function sentenceText(d: Draft | null, sentenceId: string): string | undefined {
  for (const p of d?.content.paragraphs ?? []) for (const s of p.sentences) if (s.id === sentenceId) return s.standard;
  return undefined;
}

/** The sentences most students marked as confusing lately, across these classes. The same floor as the insights page. */
export async function topFlagged(classCodes: string[], limit = 2): Promise<Overview["flagged"]> {
  if (!classCodes.length) return [];
  const since = new Date(Date.now() - HELP_WINDOW_DAYS * DAY_MS).toISOString();
  const found = await db.execute(sql`
    select class_code, chapter_id, payload->>'sentenceId' as sentence_id, count(distinct learner_id)::int as learners
    from studio_events
    where class_code in (${sql.join(classCodes.map((c) => sql`${c}`), sql`, `)}) and type = 'sentence_flagged' and occurred_at >= ${since}
    group by 1, 2, 3 having count(distinct learner_id) >= ${env().insightsMinGroup}
    order by learners desc, 2, 3 limit ${limit}`);
  const out: Overview["flagged"] = [];
  for (const r of rows<{ class_code: string; chapter_id: string; sentence_id: string; learners: number }>(found)) {
    const text = sentenceText(await textDraft(r.class_code, r.chapter_id).catch(() => null), r.sentence_id);
    out.push({ classCode: r.class_code, chapterId: r.chapter_id, sentenceId: r.sentence_id, learners: r.learners, ...(text ? { text } : {}) });
  }
  return out;
}

export async function insights(classCode: string, days?: number): Promise<Insights> {
  await getClassRow(classCode);
  const floor = env().insightsMinGroup;
  const draftOf = draftCache(classCode);
  const windowDays = days ?? HELP_WINDOW_DAYS;
  const now = Date.now();
  const since = new Date(now - windowDays * DAY_MS).toISOString();
  const before = new Date(now - 2 * windowDays * DAY_MS).toISOString();
  const within = days ? sql`and occurred_at >= ${since}` : sql``;
  let hidden = 0;
  const visible = (learners: number) => {
    if (learners >= floor) return true;
    hidden++;
    return false;
  };

  const active = await db.execute(sql`
    select count(distinct learner_id)::int as n from studio_events
    where class_code = ${classCode} and occurred_at >= ${since}`);
  const quiz = await db.execute(sql`
    select chapter_id, payload->>'quizId' as quiz_id,
           count(*)::int as attempts,
           count(distinct learner_id)::int as learners,
           avg(case when (payload->>'correct')::boolean then 1.0 else 0.0 end)::float as correct_rate,
           count(payload->'tutorUsedFirst')::int as tf_n,
           sum(case when (payload->>'tutorUsedFirst')::boolean then 1 else 0 end)::int as tf_yes
    from studio_events where class_code = ${classCode} and type = 'quiz_attempted' ${within}
    group by 1, 2 order by 1, 2`);
  const wrong = await db.execute(sql`
    select distinct on (chapter_id, quiz_id) chapter_id, quiz_id, option_id, (n::float / total) as share from (
      select chapter_id, payload->>'quizId' as quiz_id, payload->>'selectedOptionId' as option_id, count(*) as n,
             sum(count(*)) over (partition by chapter_id, payload->>'quizId') as total
      from studio_events
      where class_code = ${classCode} and type = 'quiz_attempted' and not (payload->>'correct')::boolean ${within}
      group by 1, 2, 3) t
    order by chapter_id, quiz_id, n desc, option_id`);
  const picked = await db.execute(sql`
    select chapter_id, payload->>'quizId' as quiz_id, payload->>'selectedOptionId' as option_id,
           count(*)::int as n, count(distinct learner_id)::int as learners
    from studio_events where class_code = ${classCode} and type = 'quiz_attempted' ${within}
    group by 1, 2, 3 order by 1, 2, 3`);
  const previous = await db.execute(sql`
    select count(distinct learner_id)::int as n from studio_events
    where class_code = ${classCode} and occurred_at >= ${before} and occurred_at < ${since}`);
  const perDay = await db.execute(sql`
    select floor(extract(epoch from (occurred_at - ${since}::timestamptz)) / 86400)::int as day, count(distinct learner_id)::int as n
    from studio_events where class_code = ${classCode} and occurred_at >= ${since}
    group by 1`);
  const byChapter = await db.execute(sql`
    select chapter_id,
           count(distinct learner_id) filter (where type = 'chapter_opened')::int as opened,
           count(distinct learner_id) filter (where type = 'quiz_attempted')::int as quizzed,
           count(distinct learner_id) filter (where type = 'flashcard_reviewed')::int as reviewed
    from studio_events
    where class_code = ${classCode} and type in ('chapter_opened', 'quiz_attempted', 'flashcard_reviewed') ${within}
    group by 1 order by 1`);
  const [roster] = await db.select({ n: count() }).from(classMembers).where(and(eq(classMembers.classCode, classCode), eq(classMembers.role, "student")));
  const flagged = await db.execute(sql`
    select chapter_id, payload->>'sentenceId' as sentence_id, count(*)::int as n, count(distinct learner_id)::int as learners
    from studio_events where class_code = ${classCode} and type = 'sentence_flagged' ${within}
    group by 1, 2 order by learners desc, n desc, 2`);
  // A learner "needs help" with an item after two misses in the window; we count learners per item, never list them.
  const stuck = await db.execute(sql`
    select kind, chapter_id, item_id, count(*)::int as learners from (
      select 'quiz' as kind, chapter_id, payload->>'quizId' as item_id, learner_id
      from studio_events
      where class_code = ${classCode} and type = 'quiz_attempted' and not (payload->>'correct')::boolean and occurred_at >= ${since}
      group by 1, 2, 3, 4 having count(*) >= 2
      union all
      select 'flashcard', chapter_id, payload->>'cardId', learner_id
      from studio_events
      where class_code = ${classCode} and type = 'flashcard_reviewed' and payload->>'rating' = 'again' and occurred_at >= ${since}
      group by 1, 2, 3, 4 having count(*) >= 2) t
    group by 1, 2, 3 order by learners desc, 1, 2, 3`);
  const asked = await db.execute(sql`
    select e.event_id, e.chapter_id, e.payload->>'questionText' as question_text, e.payload->'paragraphIds' as paragraph_ids,
           e.occurred_at, r.text as reply_text
    from studio_events e left join studio_replies r on r.event_id = e.event_id
    where e.class_code = ${classCode} and e.type = 'question_escalated'
    order by e.occurred_at desc`);

  const wrongBy = new Map(rows<{ chapter_id: string; quiz_id: string; option_id: string; share: number }>(wrong).map((r) => [`${r.chapter_id}/${r.quiz_id}`, r]));
  // How the answers split, naming only options that enough different learners chose.
  const choicesBy = new Map<string, { id: string; n: number; learners: number }[]>();
  for (const r of rows<{ chapter_id: string; quiz_id: string; option_id: string; n: number; learners: number }>(picked)) {
    const key = `${r.chapter_id}/${r.quiz_id}`;
    choicesBy.set(key, [...(choicesBy.get(key) ?? []), { id: r.option_id, n: r.n, learners: r.learners }]);
  }
  const round = (x: number) => Math.round(x * 1000) / 1000;

  const quizzes: Insights["quizzes"] = [];
  for (const r of rows<{ chapter_id: string; quiz_id: string; attempts: number; learners: number; correct_rate: number; tf_n: number; tf_yes: number }>(quiz)) {
    if (!visible(r.learners)) continue;
    const item = (await draftOf(r.chapter_id))?.study.quiz.find((q) => q.id === r.quiz_id);
    const top = wrongBy.get(`${r.chapter_id}/${r.quiz_id}`);
    quizzes.push({
      quizId: r.quiz_id,
      attempts: r.attempts,
      correctRate: round(r.correct_rate),
      ...(top ? { mostChosenWrongOptionId: top.option_id, mostChosenWrongShare: round(Number(top.share)) } : {}),
      choices: (choicesBy.get(`${r.chapter_id}/${r.quiz_id}`) ?? []).filter((c) => c.learners >= floor).map((c) => ({ id: c.id, share: round(c.n / r.attempts) })),
      chapterId: r.chapter_id,
      learners: r.learners,
      ...(r.tf_n > 0 ? { tutorFirstRate: Math.round((r.tf_yes / r.tf_n) * 1000) / 1000 } : {}),
      ...(item ? { item: { stem: item.stem, options: item.options, correctOptionId: item.correctOptionId } } : {}),
    });
  }

  const flaggedSentences: Insights["flaggedSentences"] = [];
  for (const r of rows<{ chapter_id: string; sentence_id: string; n: number; learners: number }>(flagged)) {
    if (!visible(r.learners)) continue;
    const text = sentenceText(await draftOf(r.chapter_id), r.sentence_id);
    flaggedSentences.push({ sentenceId: r.sentence_id, count: r.n, chapterId: r.chapter_id, learners: r.learners, ...(text ? { text } : {}) });
  }

  const needHelp: Insights["needHelp"] = [];
  for (const r of rows<{ kind: "quiz" | "flashcard"; chapter_id: string; item_id: string; learners: number }>(stuck)) {
    if (!visible(r.learners)) continue;
    const d = await draftOf(r.chapter_id);
    const label = r.kind === "quiz" ? d?.study.quiz.find((q) => q.id === r.item_id)?.stem : d?.study.flashcards.find((c) => c.id === r.item_id)?.front;
    needHelp.push({ kind: r.kind, chapterId: r.chapter_id, itemId: r.item_id, learners: r.learners, ...(label ? { label } : {}) });
  }

  const daily = Array.from({ length: windowDays }, () => 0);
  for (const r of rows<{ day: number; n: number }>(perDay)) daily[Math.min(windowDays - 1, Math.max(0, r.day))] += r.n;

  const progress: NonNullable<Insights["progress"]> = [];
  for (const r of rows<{ chapter_id: string; opened: number; quizzed: number; reviewed: number }>(byChapter)) {
    const shown = (n: number) => (n >= floor ? n : undefined);
    progress.push({ chapterId: r.chapter_id, opened: shown(r.opened), quizzed: shown(r.quizzed), reviewed: shown(r.reviewed) });
  }

  return {
    activeLearners: Number(rows<{ n: number }>(active)[0].n),
    previousActiveLearners: Number(rows<{ n: number }>(previous)[0].n),
    students: Number(roster.n),
    windowDays,
    daily,
    progress,
    minGroup: floor,
    hiddenBelowFloor: hidden,
    quizzes,
    flaggedSentences,
    needHelp,
    // Questions are shown one by one: each was sent with the learner's consent, to be answered.
    escalatedQuestions: rows<Row & { event_id: string; chapter_id: string; question_text: string; paragraph_ids: unknown; occurred_at: Date | string; reply_text: string | null }>(asked).map((r) => ({
      eventId: r.event_id,
      questionText: r.question_text,
      occurredAt: new Date(r.occurred_at).toISOString(),
      replied: r.reply_text !== null,
      chapterId: r.chapter_id,
      ...(Array.isArray(r.paragraph_ids) && r.paragraph_ids.length ? { paragraphIds: r.paragraph_ids as string[] } : {}),
      ...(r.reply_text !== null ? { replyText: r.reply_text } : {}),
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

// ---- retention (events older than EVENTS_RETENTION_DAYS, default 180, with their replies)

export async function purgeOldEvents(now = new Date()): Promise<number> {
  const cutoff = new Date(now.getTime() - env().eventsRetentionDays * 24 * 3600 * 1000);
  const old = await db.select({ id: events.eventId }).from(events).where(lt(events.occurredAt, cutoff));
  if (!old.length) return 0;
  const ids = old.map((o) => o.id);
  await db.delete(replies).where(inArray(replies.eventId, ids));
  await db.delete(events).where(inArray(events.eventId, ids));
  return ids.length;
}
