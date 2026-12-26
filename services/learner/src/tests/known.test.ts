import { beforeEach, describe, expect, it } from "vitest";
import { db, updateProfile, type ClassRow } from "../db/db";
import { markSeen, newSince, startKnown } from "../sync/known";
import { resetDb } from "./helpers";

const chapter = (chapterId: string, announce = false, publishedAt = "2026-12-20T10:00:00Z") => ({ chapterId, title: chapterId, version: 1, manifestUrl: "", publishedAt, clientBytes: 1, announce });
const row = (classCode: string, ...chapters: ReturnType<typeof chapter>[]) => ({ classCode, name: classCode, language: "en", lastCheckedAt: "", index: { classCode, name: classCode, subject: classCode, grade: 6, language: "en", chapters } }) as ClassRow;
const news = async () => {
  const known = (await db.profile.get(1))!.known!;
  const { subjects, chapters } = newSince(await db.classes.toArray(), known, new Set());
  return [...subjects.map((s) => s.classCode), ...chapters.map((c) => c.chapter.chapterId)];
};

describe("what is new to the student", () => {
  beforeEach(async () => {
    await resetDb();
    await updateProfile({ account: { userId: "u1" } as never });
    await db.classes.put(row("SCI", chapter("old"), chapter("told", true)));
    await startKnown();
  });

  it("is nothing the student already had, apart from a chapter the teacher announced", async () => {
    expect(await news()).toEqual(["told"]);
    await markSeen({ chapterId: "told" });
    expect(await news()).toEqual([]);
  });

  it("is a subject or a chapter added later, until it is opened", async () => {
    await db.classes.put(row("SCI", chapter("old"), chapter("told", true), chapter("added", false, "2026-12-22T10:00:00Z")));
    await db.classes.put(row("ENG", chapter("first")));
    // A new subject is one line, not one for each of its chapters.
    expect(await news()).toEqual(["ENG", "added", "told"]);
    await markSeen({ classCode: "ENG" });
    await markSeen({ chapterId: "added" });
    expect(await news()).toEqual(["told"]);
  });

  it("is taken once, and afresh for another student on the phone", async () => {
    await db.classes.put(row("ENG"));
    await startKnown();
    expect(await news()).toContain("ENG");
    await updateProfile({ account: { userId: "u2" } as never });
    await startKnown();
    expect(await news()).toEqual(["told"]);
  });
});
