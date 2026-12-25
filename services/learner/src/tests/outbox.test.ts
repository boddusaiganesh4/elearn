import { beforeEach, describe, expect, it } from "vitest";
import { db } from "../db/db";
import { ApiError } from "../api/http";
import { backoffDelay, flushOutbox, recordEvent, type PostResult } from "../sync/outbox";
import { resetDb } from "./helpers";
import { ulid } from "../lib/crypto";
import { errorsFor } from "./schema";

const ctx = { classCode: "K7M2QX", chapterId: "how-plants-make-food", chapterVersion: 1 };
const ask = { questionText: "q", consent: true };

beforeEach(async () => {
  await resetDb();
});

describe("what may be sent", () => {
  it("a question the learner sent, and a mark on a sentence", async () => {
    const asked = await recordEvent("question_escalated", { questionText: "q", consent: true, tutorAnswerShown: false }, ctx);
    const marked = await recordEvent("sentence_flagged", { sentenceId: "p001.s01", reason: "confusing" }, ctx);
    expect([errorsFor(asked), errorsFor(marked)]).toEqual([[], []]);
    expect(await db.outbox.count()).toBe(2);
  });
  it("never study progress, not even what an older version had queued", async () => {
    const asked = await recordEvent("question_escalated", { questionText: "q", consent: true }, ctx);
    for (const type of ["chapter_opened", "quiz_attempted", "flashcard_reviewed", "word_saved"] as const) await db.outbox.put({ eventId: type, event: { ...asked!, eventId: type, type }, attempts: 0, nextTryAt: 0 });
    const sent: string[] = [];
    await flushOutbox(Date.now() + 1000, (async (events: { type: string }[]) => {
      sent.push(...events.map((e) => e.type));
      return { accepted: 1, duplicates: 0, rejected: [] };
    }) as never);
    expect(sent).toEqual(["question_escalated"]);
    expect(await db.outbox.count()).toBe(0);
  });
});

describe("ulid", () => {
  it("is 26 Crockford characters and sortable by time", () => {
    const a = ulid(1_000_000);
    const b = ulid(2_000_000);
    expect(a).toMatch(/^[0-9A-HJKMNP-TV-Z]{26}$/);
    expect(a < b).toBe(true);
  });
});

describe("backoff", () => {
  it("grows exponentially, is jittered and capped at one hour", () => {
    expect(backoffDelay(1, () => 1)).toBe(10000);
    expect(backoffDelay(1, () => 0)).toBe(5000);
    expect(backoffDelay(30, () => 1)).toBe(3600000);
  });
});

describe("flush", () => {
  it("sends batches of at most 50, removes done events and drops rejected ones", async () => {
    for (let i = 0; i < 60; i++) await recordEvent("question_escalated", ask, ctx);
    const sizes: number[] = [];
    const rejectedId = (await db.outbox.toArray())[0].eventId;
    const post = async (events: { eventId: string }[]): Promise<PostResult> => {
      sizes.push(events.length);
      return { accepted: events.length - 1, duplicates: 0, rejected: sizes.length === 1 ? [{ eventId: rejectedId, reason: "bad" }] : [] };
    };
    const res = await flushOutbox(Date.now() + 1000, post as never);
    expect(sizes).toEqual([50, 10]);
    expect(res.dropped).toBe(1);
    expect(await db.outbox.count()).toBe(0);
    expect(await db.debug.count()).toBe(1);
  });
  it("keeps the same events and eventIds after a network error, with a later nextTryAt", async () => {
    const ev = await recordEvent("question_escalated", ask, ctx);
    const now = Date.now() + 1000;
    const res = await flushOutbox(now, (async () => {
      throw new ApiError(503, "upstream_unavailable", "down");
    }) as never);
    expect(res.failed).toBe(1);
    const row = (await db.outbox.toArray())[0];
    expect(row.eventId).toBe(ev?.eventId);
    expect(row.attempts).toBe(1);
    expect(row.nextTryAt).toBeGreaterThan(now);
    const again = await flushOutbox(now, (async () => ({ accepted: 0, duplicates: 0, rejected: [] })) as never);
    expect(again.sent).toBe(0);
  });
});
