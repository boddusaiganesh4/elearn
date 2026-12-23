import { and, asc, eq } from "drizzle-orm";
import { db } from "@/db";
import { chapters, classes, textbooks } from "@/db/schema";
import { upsertClass, type ClassMeta } from "@/lib/clients/registry";
import { fail } from "@/lib/http";
import type { FieldError } from "@/lib/schemas";
import { asUnavailable } from "@/lib/upstream";
import type { Textbook } from "@/lib/types";

const MAX_BOOKS = 12;
const MAX_CHAPTERS = 100;
const MAX_TITLE = 200;

export type TextbookInput = { title: string; chapters: string[] };

/** "3. Heat", "Chapter 3: Heat" and "3<tab>Heat" are all the chapter "Heat": the list's order gives the number. */
const NUMBERING = /^\s*(?:chapter\s+)?\d{1,3}\s*(?:[.):\-–]|\t)\s*/i;

export function parseTextbook(body: unknown, path = ""): TextbookInput {
  const b = (body ?? {}) as Record<string, unknown>;
  const errors: FieldError[] = [];
  const title = typeof b.title === "string" ? b.title.trim() : "";
  if (!title || title.length > MAX_TITLE) errors.push({ path: `${path}/title`, message: `is required, up to ${MAX_TITLE} characters` });
  const lines = Array.isArray(b.chapters) && b.chapters.every((c) => typeof c === "string") ? (b.chapters as string[]) : null;
  const titles = (lines ?? []).map((c) => c.replace(NUMBERING, "").trim()).filter(Boolean);
  if (!titles.length || titles.length > MAX_CHAPTERS) errors.push({ path: `${path}/chapters`, message: `needs 1 to ${MAX_CHAPTERS} chapter titles, one per line` });
  else if (titles.some((t) => t.length > MAX_TITLE)) errors.push({ path: `${path}/chapters`, message: `a chapter title is longer than ${MAX_TITLE} characters` });
  if (errors.length) throw fail.validation("The textbook details are not valid.", errors);
  return { title, chapters: titles };
}

const numbered = (titles: string[]) => titles.map((title, i) => ({ number: i + 1, title }));

/** A readable id from the title, unique among the class's books. Titles in another script fall back to "book". */
export function textbookId(title: string, taken: string[]): string {
  const base = title.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 50).replace(/-+$/, "") || "book";
  let id = base;
  for (let n = 2; taken.includes(id); n++) id = `${base}-${n}`;
  return id;
}

export const newTextbook = (input: TextbookInput, taken: string[] = []): Textbook =>
  ({ id: textbookId(input.title, taken), title: input.title, chapters: numbered(input.chapters) });

export async function listTextbooks(classCode: string): Promise<Textbook[]> {
  const rows = await db.select().from(textbooks).where(eq(textbooks.classCode, classCode)).orderBy(asc(textbooks.createdAt), asc(textbooks.id));
  return rows.map((r) => ({ id: r.id, title: r.title, chapters: r.chapters }));
}

type ClassRow = typeof classes.$inferSelect;

/** What the registry is told about a class. Every PUT replaces the whole description, so it must be complete. */
export function classMeta(row: Pick<ClassRow, "name" | "subject" | "grade" | "language" | "teacherName" | "section">, books: Textbook[]): ClassMeta {
  return {
    name: row.name,
    subject: row.subject,
    grade: row.grade,
    language: row.language,
    ...(row.teacherName ? { teacherName: row.teacherName } : {}),
    ...(row.section ? { section: row.section } : {}),
    ...(books.length ? { textbooks: books } : {}),
  };
}

async function classRow(classCode: string): Promise<ClassRow> {
  const [row] = await db.select().from(classes).where(eq(classes.classCode, classCode));
  if (!row) throw fail.notFound(`There is no class with code ${classCode}.`);
  return row;
}

/** Registry first, like the class itself: if it cannot be reached nothing is stored. */
async function tellRegistry(classCode: string, books: Textbook[]): Promise<void> {
  const row = await classRow(classCode);
  try {
    await upsertClass(classCode, classMeta(row, books));
  } catch (e) {
    asUnavailable(e, "registry");
  }
}

export async function addTextbook(classCode: string, book: Textbook): Promise<Textbook> {
  const books = await listTextbooks(classCode);
  if (books.length >= MAX_BOOKS) throw fail.conflict(`A class can have up to ${MAX_BOOKS} textbooks.`);
  await tellRegistry(classCode, [...books, book]);
  await db.insert(textbooks).values({ classCode, ...book });
  return book;
}

export async function createTextbook(classCode: string, body: unknown): Promise<Textbook> {
  await classRow(classCode);
  const input = parseTextbook(body);
  const books = await listTextbooks(classCode);
  if (books.some((b) => b.title.toLowerCase() === input.title.toLowerCase())) throw fail.conflict(`This class already has a textbook called ${input.title}.`);
  return addTextbook(classCode, newTextbook(input, books.map((b) => b.id)));
}

/** The highest chapter number of this book that a chapter of the class uses, or 0. */
async function highestUsed(classCode: string, id: string): Promise<number> {
  const rows = await db.select({ n: chapters.textbookNumber }).from(chapters).where(and(eq(chapters.classCode, classCode), eq(chapters.textbookId, id)));
  return Math.max(0, ...rows.map((r) => r.n ?? 0));
}

export async function saveTextbook(classCode: string, book: Textbook): Promise<Textbook> {
  const books = (await listTextbooks(classCode)).map((b) => (b.id === book.id ? book : b));
  await tellRegistry(classCode, books);
  await db.update(textbooks).set({ title: book.title, chapters: book.chapters }).where(and(eq(textbooks.classCode, classCode), eq(textbooks.id, book.id)));
  return book;
}

export async function updateTextbook(classCode: string, id: string, body: unknown): Promise<Textbook> {
  await classRow(classCode);
  if (!(await listTextbooks(classCode)).some((b) => b.id === id)) throw fail.notFound("This class has no such textbook.");
  const input = parseTextbook(body);
  const used = await highestUsed(classCode, id);
  if (input.chapters.length < used) throw fail.conflict(`Chapter ${used} of this book has been added to the class, so the list needs at least ${used} lines.`);
  return saveTextbook(classCode, { id, title: input.title, chapters: numbered(input.chapters) });
}

export async function deleteTextbook(classCode: string, id: string): Promise<{ title: string }> {
  await classRow(classCode);
  const books = await listTextbooks(classCode);
  const book = books.find((b) => b.id === id);
  if (!book) throw fail.notFound("This class has no such textbook.");
  if (await highestUsed(classCode, id)) throw fail.conflict("Chapters of this book have been added to the class. Delete those chapters first.");
  await tellRegistry(classCode, books.filter((b) => b.id !== id));
  await db.delete(textbooks).where(and(eq(textbooks.classCode, classCode), eq(textbooks.id, id)));
  return { title: book.title };
}
