import { beforeEach, describe, expect, it } from "vitest";
import { db, updateProfile } from "../db/db";
import { ApiError } from "../api/http";
import { backoffDelay, flushOutbox, recordEvent, type PostResult } from "../sync/outbox";
import { resetDb } from "./helpers";
import { ulid } from "../lib/crypto";
import { errorsFor } from "./schema";

const ctx = { classCode: "K7M2QX", chapterId: "how-plants-make-food", chapterVersion: 1 };
const quiz = { quizId: "quiz-chlorophyll-role", selectedOptionId: "b", correct: false, hintsUsed: 0 };

beforeEach(async () => {
  await resetDb();
});

describe("event gating", () => {
  it("creates no upload when progress sharing is off (default)", async () => {
    expect(await recordEvent("quiz_attempted", quiz, ctx)).toBeNull();
    expect(await db.outbox.count()).toBe(0);
  });
  it("queues schema-valid events when sharing is on", async () => {
    await updateProfile({ shareProgress: true });
    const ev = await recordEvent("quiz_attempted", quiz, ctx);
    expect(ev).not.toBeNull();
    expect(await db.outbox.count()).toBe(1);
    expect(errorsFor(ev)).toEqual([]);
  });
  it("always queues question_escalated (consent was collected by the caller)", async () => {
    const ev = await recordEvent("question_escalated", { questionText: "q", consent: true, tutorAnswerShown: false }, ctx);
    expect(ev?.type).toBe("question_escalated");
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
    await updateProfile({ shareProgress: true });
    for (let i = 0; i < 60; i++) await recordEvent("word_saved", { termId: "chlorophyll" }, ctx);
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
    await updateProfile({ shareProgress: true });
    const ev = await recordEvent("word_saved", { termId: "chlorophyll" }, ctx);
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
