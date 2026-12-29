/** How the class indexes on this phone become the library a student browses: class, subject, textbook, chapter. */
import type { ClassRow, PackRow, ProgressRow } from "../db/db";
import { getLang } from "../i18n";
import type { ClassChapter, ClassIndex, Textbook } from "./types";
import { coverFor, type Cover } from "@design/covers";

/** A chapter's title in a language: the app's, unless another is asked for. The English one when it has no other. */
export const titleOf = (chapter: ClassChapter, language: string = getLang()): string =>
  (language === "en" ? undefined : chapter.languages?.find((l) => l.language === language)?.title) ?? chapter.title;

/** The title of a downloaded chapter, which the class list knows in every language. An imported file has only English. */
export const packTitle = (rows: ClassRow[], pack: PackRow): string => {
  const found = rows.find((c) => c.classCode === pack.classCode)?.index.chapters.find((c) => c.chapterId === pack.chapterId);
  return found ? titleOf(found) : pack.manifest.title;
};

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

/** A textbook of a subject, or the chapters that belong to none (its title is then empty). A subject always has at least one. */
export interface Book {
  id: string;
  title: string;
  lines: BookLine[];
}

export function booksOf(index: ClassIndex): Book[] {
  const books: Book[] = (index.textbooks ?? []).map((b) => ({ id: b.id, title: b.title, lines: bookLines(index, b) }));
  const loose = looseChapters(index);
  if (loose.length || !books.length) books.push({ id: OTHER_BOOK, title: "", lines: loose.map((c, i) => ({ number: i + 1, title: c.title, chapter: c })) });
  return books;
}

/** The textbook a subject opens at: the first with something to study. */
export const mainBook = (books: Book[]): Book => books.find((b) => b.lines.some((l) => l.chapter)) ?? books[0];

/** The address of a subject; with a chapter, at the textbook that chapter is in. */
export function subjectPath(index: ClassIndex, chapterId?: string): string {
  const books = booksOf(index);
  const book = books.find((b) => b.lines.some((l) => l.chapter && l.chapter.chapterId === chapterId));
  return !book || book === mainBook(books) ? `/subject/${index.classCode}` : `/book/${index.classCode}/${book.id}`;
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

/** The chapters the teacher announced that this student has not opened, the newest first. */
export function newFromTeacher(rows: ClassRow[], opened: Set<string>): Published[] {
  return published(rows)
    .filter((p) => p.chapter.announce && !opened.has(p.chapter.chapterId))
    .sort((a, b) => b.chapter.publishedAt.localeCompare(a.chapter.publishedAt));
}

/** The downloaded copy that serves a class's chapter. A pack of another class with the same id is not it. */
export const subjectOf = (rows: ClassRow[], chapterId?: string): string =>
  rows.find((c) => c.index.chapters.some((x) => x.chapterId === chapterId))?.index.subject ?? "";

/** The cover of a chapter, wherever it is shown. A file brought in from elsewhere is in no class: its id decides. */
export function coverIn(rows: ClassRow[], chapterId: string, classCode?: string): Cover {
  const row = rows.find((c) => (!classCode || c.classCode === classCode) && c.index.chapters.some((x) => x.chapterId === chapterId));
  return coverFor(row?.index.chapters.find((x) => x.chapterId === chapterId)?.cover, row?.index.subject ?? "", chapterId);
}

export const packFor = (packs: PackRow[], classCode: string, chapterId: string): PackRow | undefined =>
  packs.find((p) => p.chapterId === chapterId && (p.imported || p.classCode === classCode));

/**
 * The chapter being studied, which Home is about: of the chapters on the phone, the one opened or downloaded last. Only
 * looking at a chapter that is not on the phone changes nothing, and after deleting one it is the one before it.
 */
export function studying(rows: ClassRow[], packs: PackRow[], progress: Pick<ProgressRow, "chapterId" | "lastOpenedAt">[]): Published | undefined {
  const opened = new Map(progress.map((p) => [p.chapterId, p.lastOpenedAt ?? ""]));
  let best: { at: string; p: Published } | undefined;
  for (const p of published(rows)) {
    const pack = packFor(packs, p.row.classCode, p.chapter.chapterId);
    if (!pack) continue;
    const seen = opened.get(pack.chapterId) ?? "";
    const at = seen > pack.installedAt ? seen : pack.installedAt;
    if (!best || at > best.at) best = { at, p };
  }
  return best?.p;
}
