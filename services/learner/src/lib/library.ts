/** How the class indexes on this phone become the library a student browses: class, subject, textbook, chapter. */
import type { ClassRow, PackRow } from "../db/db";
import type { ClassChapter, ClassIndex, Textbook } from "./types";

/** The "book" that holds the chapters belonging to no textbook. Not a possible textbook id. */
export const OTHER_BOOK = "_other";

/**
 * Classes of the same grade and section are one class to a student, with a subject each. A class without a section stands
 * on its own. The key is used in the address.
 */
export function groupKey(row: ClassRow): string {
  const section = row.index.section?.trim();
  return section ? `${row.index.grade}-${encodeURIComponent(section.toLowerCase())}` : row.classCode;
}

export interface ClassGroup {
  key: string;
  grade: number;
  section?: string;
  classes: ClassRow[];
}

export function groupClasses(rows: ClassRow[]): ClassGroup[] {
  const groups = new Map<string, ClassGroup>();
  for (const row of rows) {
    const key = groupKey(row);
    const group = groups.get(key) ?? { key, grade: row.index.grade, section: row.index.section?.trim(), classes: [] };
    group.classes.push(row);
    groups.set(key, group);
  }
  for (const g of groups.values()) g.classes.sort((a, b) => a.index.subject.localeCompare(b.index.subject));
  return [...groups.values()].sort((a, b) => b.grade - a.grade || (a.section ?? "").localeCompare(b.section ?? "") || a.classes[0].name.localeCompare(b.classes[0].name));
}

export interface BookLine {
  number: number;
  title: string;
  /** Absent: the teacher has not published it. */
  chapter?: ClassChapter;
}

/** A textbook's chapter list with what has been published filled in. */
export function bookLines(index: ClassIndex, book: Textbook): BookLine[] {
  const mine = index.chapters.filter((c) => c.textbookId === book.id && c.number);
  const lines: BookLine[] = book.chapters.map((l) => ({ number: l.number, title: l.title, chapter: mine.find((c) => c.number === l.number) }));
  for (const c of mine) if (!lines.some((l) => l.number === c.number)) lines.push({ number: c.number!, title: c.title, chapter: c });
  return lines.sort((a, b) => a.number - b.number);
}

/** Published chapters that are not on any textbook's list, so nothing published is ever out of reach. */
export function looseChapters(index: ClassIndex): ClassChapter[] {
  const placed = new Set((index.textbooks ?? []).flatMap((b) => bookLines(index, b)).map((l) => l.chapter?.chapterId));
  return index.chapters.filter((c) => !placed.has(c.chapterId));
}

/** Where a chapter sits: its textbook and number, or its position in the class's list. */
export function chapterPlace(index: ClassIndex, chapterId: string): { book?: Textbook; number: number } {
  const chapter = index.chapters.find((c) => c.chapterId === chapterId);
  const book = index.textbooks?.find((b) => b.id === chapter?.textbookId);
  if (book && chapter?.number) return { book, number: chapter.number };
  return { number: index.chapters.findIndex((c) => c.chapterId === chapterId) + 1 };
}

export interface Published {
  row: ClassRow;
  chapter: ClassChapter;
}

export const published = (rows: ClassRow[]): Published[] => rows.flatMap((row) => row.index.chapters.map((chapter) => ({ row, chapter })));

/** The newest chapter the teacher announced that this student has not opened. */
export function newFromTeacher(rows: ClassRow[], opened: Set<string>): Published | undefined {
  return published(rows)
    .filter((p) => p.chapter.announce && !opened.has(p.chapter.chapterId))
    .sort((a, b) => b.chapter.publishedAt.localeCompare(a.chapter.publishedAt))[0];
}

/** The downloaded copy that serves a class's chapter. A pack of another class with the same id is not it. */
export const packFor = (packs: PackRow[], classCode: string, chapterId: string): PackRow | undefined =>
  packs.find((p) => p.chapterId === chapterId && (p.imported || p.classCode === classCode));
