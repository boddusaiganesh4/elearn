import { createEmptyCard, fsrs, Rating } from "ts-fsrs";
import { beforeEach, describe, expect, it } from "vitest";
import { db, type Ease, type ReviewRow } from "../db/db";
import { buildQueue, dueBetween, formatInterval, fromStored, liveIds, liveKeys, localDay, newCandidates, nodeClue, preview, quizEase, schedule, toStored } from "../lib/srs";
import type { MindNode } from "../lib/types";
import { exportProgress, importProgress, rateItem } from "../state/reviews";

const T0 = Date.UTC(2026, 0, 5, 9, 0, 0); // fixed clock
const DAY = 86_400_000;
const G: Record<Ease, Rating.Again | Rating.Hard | Rating.Good | Rating.Easy> = { again: Rating.Again, hard: Rating.Hard, good: Rating.Good, easy: Rating.Easy };

const row = (chapterId: string, itemId: string, due: number, introducedOn = "2025-12-01"): ReviewRow => ({
  chapterId, itemId, kind: itemId.split(":")[0] as ReviewRow["kind"], due, reviewedAt: due - DAY, lastEase: "good", introducedOn,
  card: { ...toStored(createEmptyCard(new Date(due))), due },
});

describe("FSRS scheduling", () => {
  it("matches ts-fsrs exactly over a fixed review history", () => {
    const lib = fsrs({ request_retention: 0.9, maximum_interval: 365, enable_fuzz: false });
    const history: [Ease, number][] = [["good", 0], ["good", 10 * 60_000], ["again", 3 * DAY], ["hard", 3 * DAY + 600_000], ["good", 6 * DAY], ["easy", 20 * DAY]];
    let ours: ReturnType<typeof schedule> | undefined;
    let theirs = createEmptyCard(new Date(T0));
    for (const [ease, at] of history) {
      ours = schedule(ours, ease, T0 + at);
      theirs = lib.next(theirs, new Date(T0 + at), G[ease]).card;
      expect(ours.due).toBe(theirs.due.getTime());
      expect(ours.stability).toBeCloseTo(theirs.stability, 10);
      expect(ours.difficulty).toBeCloseTo(theirs.difficulty, 10);
      expect(ours.state).toBe(theirs.state);
    }
  });

  it("survives a JSON round trip unchanged (export/import and IndexedDB)", () => {
    const s = schedule(schedule(undefined, "good", T0), "good", T0 + 600_000);
    const back = JSON.parse(JSON.stringify(s));
    expect(back).toEqual(s);
    expect(toStored(fromStored(back))).toEqual(s);
  });

  it("orders intervals again < hard < good < easy and the short option stays near 60 days", () => {
    let s = schedule(undefined, "good", T0);
    for (let i = 1; i < 12; i++) s = schedule(s, "easy", s.due);
    const p = preview(s, s.due);
    expect(p.again).toBeLessThan(p.hard);
    expect(p.hard).toBeLessThan(p.good);
    expect(p.good).toBeLessThan(p.easy);
    // ts-fsrs clamps each interval to the maximum, then keeps good >= hard + 1 and easy >= good + 1, so the cap can be
    // exceeded by up to two days. Documented here so a library change shows up.
    expect(schedule(s, "easy", s.due).scheduled_days).toBeLessThanOrEqual(365 + 2);
    let short = schedule(undefined, "good", T0, { short: true });
    for (let i = 1; i < 12; i++) short = schedule(short, "easy", short.due, { short: true });
    expect(short.scheduled_days).toBeLessThanOrEqual(60 + 2);
  });

  it("rates quiz outcomes without ever inferring Easy", () => {
    expect(quizEase(true, 1, 0)).toBe("good");
    expect(quizEase(true, 1, 1)).toBe("hard");
    expect(quizEase(true, 2, 0)).toBe("hard");
    expect(quizEase(false, 2, 0)).toBe("again");
  });

  it("formats intervals with real plurals", () => {
    expect(formatInterval(60_000, "en")).toBe("1 minute");
    expect(formatInterval(10 * 60_000, "en")).toBe("10 minutes");
    expect(formatInterval(3 * DAY, "en")).toBe("3 days");
    expect(formatInterval(65 * DAY, "en")).toBe("2 months");
  });
});

describe("daily queue", () => {
  const study = { flashcards: [{ id: "c1" }, { id: "c2" }, { id: "c3" }].map((c) => ({ ...c, front: "", back: "", paragraphIds: [] })), quiz: [] };
  const studyB = { flashcards: [{ id: "b1", front: "", back: "", paragraphIds: [] }], quiz: [{ id: "q1" } as never] };
  const live = liveKeys(new Map([["a", new Set(["card:c1", "card:c2", "card:c3"])], ["b", new Set(["card:b1", "quiz:q1"])]]));

  it("puts due items first (oldest first), then new items taking turns across chapters", () => {
    const rows = [row("a", "card:c2", T0 - 1000), row("a", "card:c1", T0 - 5000), row("b", "card:b1", T0 + DAY)];
    const q = buildQueue(rows, [...newCandidates("a", study), ...newCandidates("b", studyB)], live, T0, 10);
    expect(q.map((x) => `${x.chapterId}/${x.itemId}`)).toEqual(["a/card:c1", "a/card:c2", "a/card:c3", "b/quiz:q1"]);
    expect(q[0].ref).toBe("c1");
  });

  it("respects the daily new-item allowance, counting items introduced today", () => {
    const today = localDay(T0);
    const rows = [row("a", "card:c1", T0 + DAY, today)];
    const q = buildQueue(rows, [...newCandidates("a", study), ...newCandidates("b", studyB)], live, T0, 2);
    expect(q.map((x) => x.itemId)).toEqual(["card:c2"]);
  });

  it("skips rows for items a pack update removed", () => {
    const q = buildQueue([row("a", "card:gone", T0 - 1)], [], live, T0, 0);
    expect(q).toEqual([]);
    expect(dueBetween([row("a", "card:c1", T0 + 3600_000), row("a", "card:gone", T0 + 60_000)], live, T0, T0 + DAY)).toBe(1);
  });

  it("counts due items the same way the library computes them on a fixed fixture", () => {
    const lib = fsrs({ request_retention: 0.9, maximum_interval: 365, enable_fuzz: false });
    const rows: ReviewRow[] = [];
    const eases: Ease[] = ["again", "hard", "good", "easy", "good", "good"];
    eases.forEach((e, i) => {
      const card = lib.next(createEmptyCard(new Date(T0)), new Date(T0), G[e]).card;
      rows.push({ ...row("a", `card:x${i}`, card.due.getTime()), card: toStored(card) });
    });
    const keys = liveKeys(new Map([["a", new Set(rows.map((r) => r.itemId))]]));
    for (const at of [T0 + 2 * 60_000, T0 + 11 * 60_000, T0 + 2 * DAY, T0 + 30 * DAY]) {
      const expected = rows.filter((r) => r.card.due <= at).length;
      expect(buildQueue(rows, [], keys, at, 0)).toHaveLength(expected);
    }
  });
});

describe("mind-map nodes", () => {
  const nodes: MindNode[] = [
    { id: "root", parentId: null, depth: 0, label: "Plants", paragraphIds: [] },
    { id: "a", parentId: "root", depth: 1, label: "Photosynthesis", definition: "Making food from light", paragraphIds: [] },
    { id: "b", parentId: "root", depth: 1, label: "Parts", paragraphIds: [] },
    { id: "b1", parentId: "b", depth: 2, label: "Leaf", paragraphIds: [] },
  ] as MindNode[];
  it("offers a node only when something on screen lets the learner recall it", () => {
    expect(nodeClue(nodes[0], nodes)).toBeNull();
    expect(nodeClue(nodes[1], nodes)).toEqual({ path: ["Plants"], clue: ["Making food from light"] });
    expect(nodeClue(nodes[2], nodes)).toEqual({ path: ["Plants"], clue: ["Leaf"] });
    expect(nodeClue(nodes[3], nodes)).toBeNull();
    expect([...liveIds({ flashcards: [], quiz: [] }, { nodes })]).toEqual(["node:a", "node:b"]);
  });
});

describe("storage, backup and restore", () => {
  beforeEach(async () => {
    await db.reviews.clear();
    await db.progress.clear();
  });

  it("stores ratings and keeps state through export and import into an empty device", async () => {
    await rateItem("ch-a", "card", "c1", "good", {}, T0);
    const second = await rateItem("ch-a", "card", "c1", "good", {}, T0 + 10 * 60_000);
    await rateItem("ch-a", "quiz", "q1", "again", {}, T0);
    expect(second.introducedOn).toBe(localDay(T0));
    expect(second.card.reps).toBe(2);
    const backup = await (await exportProgress()).text();
    const before = await db.reviews.toArray();
    await db.reviews.clear();
    const r = await importProgress(backup);
    expect(r.reviews).toBe(2);
    expect(await db.reviews.toArray()).toEqual(before);
  });

  it("keeps the newer review when both devices have the item, and rejects other files", async () => {
    await rateItem("ch-a", "card", "c1", "good", {}, T0);
    const old = await (await exportProgress()).text();
    const newer = await rateItem("ch-a", "card", "c1", "easy", {}, T0 + DAY);
    await importProgress(old);
    expect((await db.reviews.get(["ch-a", "card:c1"]))?.reviewedAt).toBe(newer.reviewedAt);
    await expect(importProgress("{}")).rejects.toThrow();
    await expect(importProgress("not json")).rejects.toThrow();
  });
});
