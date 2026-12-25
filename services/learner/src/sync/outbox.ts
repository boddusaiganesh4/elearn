import { EVENTS_URL } from "../api/config";
import { ApiError, NetworkError, problemFrom, request } from "../api/http";
import { db, getProfile, logDebug, type OutboxRow } from "../db/db";
import { nowIso, ulid } from "../lib/crypto";
import type { EventType, LearnerEvent } from "../lib/types";

export interface EventContext {
  classCode: string;
  chapterId: string;
  chapterVersion: number;
}

export interface PostResult {
  accepted: number;
  duplicates: number;
  rejected: { eventId: string; reason: string }[];
}

const MAX_BATCH = 50;
const MAX_DELAY_MS = 60 * 60 * 1000;

/** Exponential backoff with jitter, capped at one hour. */
export function backoffDelay(attempts: number, random: () => number = Math.random): number {
  const base = Math.min(MAX_DELAY_MS, 5000 * 2 ** attempts);
  return Math.round(base * (0.5 + random() * 0.5));
}

/** What may leave the phone. Study progress (chapters opened, answers, cards, saved words) is never sent to anyone. */
const SENT = ["question_escalated", "sentence_flagged"] as const satisfies EventType[];

/** Queue one question or one mark on a sentence. Call it only after the learner agreed to send that one. */
export async function recordEvent(type: (typeof SENT)[number], payload: Record<string, unknown>, ctx: EventContext): Promise<LearnerEvent | null> {
  const profile = await getProfile();
  if (ctx.classCode === "imported") return null;
  const event: LearnerEvent = {
    eventId: ulid(),
    type,
    classCode: ctx.classCode,
    learnerId: profile.learnerId,
    occurredAt: nowIso(),
    chapterId: ctx.chapterId,
    chapterVersion: ctx.chapterVersion,
    payload,
  };
  await db.outbox.put({ eventId: event.eventId, event, attempts: 0, nextTryAt: 0 });
  return event;
}

export async function postEvents(events: LearnerEvent[]): Promise<PostResult> {
  const res = await request(`${EVENTS_URL}/v1/events`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ events }),
  });
  if (res.status !== 202 && !res.ok) throw await problemFrom(res);
  return (await res.json()) as PostResult;
}

let inFlight: Promise<FlushSummary> | null = null;

export interface FlushSummary {
  sent: number;
  dropped: number;
  failed: number;
}

/** The teacher chat shows where each message is. Ids that are not messages are ignored. */
async function mark(eventIds: string[], status: "sent" | "failed"): Promise<void> {
  if (eventIds.length) await db.questions.where("id").anyOf(eventIds).modify({ status });
}

async function flushOnce(now: number, post: typeof postEvents): Promise<FlushSummary> {
  const summary: FlushSummary = { sent: 0, dropped: 0, failed: 0 };
  // Progress an older version of the app had put in the queue.
  await db.outbox.filter((r) => !(SENT as readonly string[]).includes(r.event.type)).delete();
  for (;;) {
    const due: OutboxRow[] = await db.outbox.where("nextTryAt").belowOrEqual(now).limit(MAX_BATCH).toArray();
    if (!due.length) return summary;
    try {
      const result = await post(due.map((r) => r.event));
      const rejected = new Set(result.rejected.map((r) => r.eventId));
      for (const r of result.rejected) await logDebug(`event ${r.eventId} rejected: ${r.reason}`);
      await mark(due.map((r) => r.eventId).filter((id) => !rejected.has(id)), "sent");
      await mark([...rejected], "failed");
      await db.outbox.bulkDelete(due.map((r) => r.eventId));
      summary.dropped += rejected.size;
      summary.sent += due.length - rejected.size;
    } catch (e) {
      const permanent = e instanceof ApiError && e.status >= 400 && e.status < 500 && e.status !== 429;
      if (permanent) {
        await logDebug(`batch dropped: ${e.code}`);
        await mark(due.map((r) => r.eventId), "failed");
        await db.outbox.bulkDelete(due.map((r) => r.eventId));
        summary.dropped += due.length;
        continue;
      }
      if (!(e instanceof NetworkError) && !(e instanceof ApiError)) throw e;
      for (const r of due) {
        await db.outbox.update(r.eventId, { attempts: r.attempts + 1, nextTryAt: now + backoffDelay(r.attempts + 1) });
      }
      summary.failed += due.length;
      return summary;
    }
  }
}

/** Send everything that is due, 50 at a time. Safe to call from many triggers at once. */
export function flushOutbox(now: number = Date.now(), post: typeof postEvents = postEvents): Promise<FlushSummary> {
  if (inFlight) return inFlight;
  inFlight = flushOnce(now, post).finally(() => {
    inFlight = null;
  });
  return inFlight;
}

/** The connection or the app is back: what was waiting out a retry delay may go now. */
export async function retryNow(): Promise<void> {
  await db.outbox.toCollection().modify({ nextTryAt: 0 });
}

export async function pollReplies(classCode: string, learnerId: string): Promise<number> {
  // "Since" is per class: a later reply in one class must not hide an earlier one in another.
  const last = (await db.replies.filter((r) => r.classCode === classCode).toArray()).map((r) => r.repliedAt).sort().pop();
  const q = new URLSearchParams({ learnerId });
  if (last) q.set("since", last);
  const res = await request(`${EVENTS_URL}/v1/public/classes/${classCode}/replies?${q}`);
  if (!res.ok) throw await problemFrom(res);
  const body = (await res.json()) as { replies: { eventId: string; text: string; repliedAt: string }[] };
  let added = 0;
  for (const r of body.replies ?? []) {
    // In one step, so that a reply being read at this moment does not turn unread again.
    await db.transaction("rw", db.replies, async () => {
      const have = await db.replies.get(r.eventId);
      // A reply the teacher corrected replaces the old one and counts as new again.
      const changed = !have || have.text !== r.text;
      await db.replies.put({ ...r, classCode, seen: changed ? false : have.seen, helped: changed ? undefined : have.helped });
      if (changed) added++;
    });
  }
  return added;
}

/** Flush, then poll replies. All failures are swallowed: the app works offline. */
export async function syncNow(classCodes: string | string[] | undefined): Promise<void> {
  try {
    await flushOutbox();
  } catch {
    /* offline or server down: try again on the next trigger */
  }
  for (const code of [classCodes ?? []].flat()) {
    if (code === "imported") continue;
    try {
      await pollReplies(code, (await getProfile()).learnerId);
    } catch {
      /* this class's replies wait for the next trigger */
    }
  }
}
