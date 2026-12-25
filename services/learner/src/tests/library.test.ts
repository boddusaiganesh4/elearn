import { describe, expect, it } from "vitest";
import type { ClassRow, PackRow, ProgressRow } from "../db/db";
import { booksOf, mainBook, newFromTeacher, OTHER_BOOK, studying, subjectPath } from "../lib/library";
import { chapterSteps } from "../lib/path";
import type { ClassChapter, Content, Mindmap, Study } from "../lib/types";

const chapter = (chapterId: string, over: Partial<ClassChapter> = {}) => ({ chapterId, title: chapterId, version: 1, manifestUrl: "", publishedAt: "2026-01-01T00:00:00Z", clientBytes: 1, ...over }) as ClassChapter;
const row = (classCode: string, chapters: ClassChapter[], over: object = {}) => ({ classCode, name: classCode, index: { classCode, subject: "Science", grade: 10, chapters, ...over } }) as unknown as ClassRow;
const pack = (chapterId: string, classCode: string, installedAt: string) => ({ chapterId, classCode, version: 1, status: "ready", installedAt }) as PackRow;

describe("the chapter Home is about", () => {
  const rows = [row("AAA222", [chapter("a"), chapter("b")]), row("BBB222", [chapter("c")])];
  const packs = [pack("a", "AAA222", "2026-01-02T00:00:00Z"), pack("c", "BBB222", "2026-01-03T00:00:00Z")];
  const id = (p = packs, progress: { chapterId: string; lastOpenedAt?: string }[] = []) => studying(rows, p, progress)?.chapter.chapterId;

  it("is the one opened or downloaded last", () => {
    expect(id()).toBe("c");
    expect(id(packs, [{ chapterId: "a", lastOpenedAt: "2026-01-04T00:00:00Z" }])).toBe("a");
    expect(id([...packs, pack("b", "AAA222", "2026-01-05T00:00:00Z")], [{ chapterId: "a", lastOpenedAt: "2026-01-04T00:00:00Z" }])).toBe("b");
  });
  it("does not change by only looking at a chapter that is not on the phone, and falls back after a delete", () => {
    expect(id(packs, [{ chapterId: "b", lastOpenedAt: "2026-02-01T00:00:00Z" }])).toBe("c");
    expect(id(packs.slice(0, 1))).toBe("a");
    expect(id([])).toBeUndefined();
  });
  it("is not taken from another class's copy of the same chapter", () => {
    expect(id([pack("a", "BBB222", "2026-01-09T00:00:00Z")])).toBeUndefined();
  });
});

describe("the textbooks of a subject", () => {
  const books = [{ id: "one", title: "One", chapters: [{ number: 1, title: "First" }] }, { id: "two", title: "Two", chapters: [{ number: 1, title: "Second" }, { number: 2, title: "Third" }] }];
  const { index } = row("AAA222", [chapter("x", { textbookId: "two", number: 1 }), chapter("loose")], { textbooks: books });

  it("puts chapters of no textbook in one of their own, and opens at the first textbook with something in it", () => {
    expect(booksOf(index).map((b) => [b.id, b.lines.length])).toEqual([["one", 1], ["two", 2], [OTHER_BOOK, 1]]);
    expect(mainBook(booksOf(index)).id).toBe("two");
    expect(subjectPath(index, "x")).toBe("/subject/AAA222");
    expect(subjectPath(index, "loose")).toBe(`/book/AAA222/${OTHER_BOOK}`);
    expect(subjectPath(index)).toBe("/subject/AAA222");
  });
  it("is one empty list when nothing is published", () => {
    const empty = booksOf(row("AAA222", []).index);
    expect(empty).toHaveLength(1);
    expect(mainBook(empty).lines).toEqual([]);
  });
});

it("new from the teacher: announced and not opened, the newest first", () => {
  const rows = [row("AAA222", [chapter("old", { announce: true }), chapter("quiet"), chapter("seen", { announce: true })]), row("BBB222", [chapter("new", { announce: true, publishedAt: "2026-01-05T00:00:00Z" })])];
  expect(newFromTeacher(rows, new Set(["seen"])).map((p) => p.chapter.chapterId)).toEqual(["new", "old"]);
});

describe("the Read step of a chapter", () => {
  const content = (pages: boolean) => ({
    paragraphs: [{ id: "p1", page: 1 }, { id: "p2", page: 1 }, { id: "p3", page: 2 }],
    ...(pages ? { pages: [{ n: 1 }, { n: 2 }, { n: 3 }] } : {}),
  }) as unknown as Content;
  const read = (pages: boolean, seen: string[]) =>
    chapterSteps(content(pages), { flashcards: [], quiz: [] } as unknown as Study, { nodes: [] } as unknown as Mindmap, { chapterId: "a", seen } as unknown as ProgressRow).steps[0];

  it("is counted in the pages of the book: a page counts when all of it was read, a page left out counts at the end", () => {
    expect(read(true, ["p1"])).toMatchObject({ count: 0, total: 3, pages: true, done: false });
    expect(read(true, ["p1", "p2"])).toMatchObject({ count: 1, total: 3, done: false });
    expect(read(true, ["p1", "p2", "p3"])).toMatchObject({ count: 3, total: 3, done: true });
    // A part that an update took away does not stand in for one that was not read.
    expect(read(true, ["old", "p1", "p2"])).toMatchObject({ count: 1, done: false });
  });
  it("is counted in parts when the chapter has no pages", () => {
    expect(read(false, ["p1", "p3"])).toMatchObject({ count: 2, total: 3, pages: false, done: false });
  });
});
