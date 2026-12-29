import crypto from "node:crypto";
import { and, count, desc, eq, inArray } from "drizzle-orm";
import { db } from "@/db";
import { chapters, classes, classMembers, downloads, drafts, events, locks, replies, textbooks } from "@/db/schema";
import type { Actor } from "@/lib/auth/core";
import { fail } from "@/lib/http";
import { errorsFor, type FieldError } from "@/lib/schemas";
import { removeClass, upsertClass } from "@/lib/clients/registry";
import { asUnavailable } from "@/lib/upstream";
import { sectionKey } from "@/lib/sections";
import { classMeta, newTextbook, parseTextbook, type TextbookInput } from "@/lib/service/textbooks";
import type { ClassCounts, ClassView } from "@/lib/types";

const ALPHABET = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";

export function newClassCode(): string {
  let code = "";
  for (const b of crypto.randomBytes(6)) code += ALPHABET[b % ALPHABET.length];
  return code;
}

type CreateInput = { name: string; subject: string; grade: number; language: string; teacherName?: string; section?: string; textbook?: TextbookInput };

export function parseCreateClass(body: unknown): CreateInput {
  const b = (body ?? {}) as Record<string, unknown>;
  const errors: FieldError[] = [];
  for (const key of ["name", "subject"] as const) {
    if (typeof b[key] !== "string" || !(b[key] as string).trim()) errors.push({ path: `/${key}`, message: "is required" });
  }
  if (!Number.isInteger(b.grade) || (b.grade as number) < 1 || (b.grade as number) > 12) errors.push({ path: "/grade", message: "must be a whole number from 1 to 12" });
  errors.push(...errorsFor("common.schema.json#/$defs/TargetLanguageCode", b.language).map((e) => ({ path: "/language", message: e.message })));
  if (b.teacherName !== undefined && typeof b.teacherName !== "string") errors.push({ path: "/teacherName", message: "must be text" });
  if (b.section !== undefined && (typeof b.section !== "string" || b.section.trim().length > 16)) errors.push({ path: "/section", message: "must be text of up to 16 characters" });
  const extra = Object.keys(b).filter((k) => !["name", "subject", "grade", "language", "teacherName", "section", "textbook"].includes(k));
  for (const k of extra) errors.push({ path: `/${k}`, message: "is not allowed" });
  if (errors.length) throw fail.validation("The class details are not valid.", errors);
  const section = typeof b.section === "string" ? b.section.trim() : "";
  return {
    name: (b.name as string).trim(),
    subject: (b.subject as string).trim(),
    grade: b.grade as number,
    language: b.language as string,
    teacherName: typeof b.teacherName === "string" && b.teacherName.trim() ? b.teacherName.trim() : undefined,
    ...(section ? { section } : {}),
    ...(b.textbook !== undefined ? { textbook: parseTextbook(b.textbook, "/textbook") } : {}),
  };
}

const toView = (r: typeof classes.$inferSelect): ClassView => ({
  classCode: r.classCode,
  name: r.name,
  subject: r.subject,
  grade: r.grade,
  language: r.language,
  ...(r.teacherName ? { teacherName: r.teacherName } : {}),
  ...(r.section ? { section: r.section } : {}),
  createdAt: r.createdAt.toISOString(),
});

/** Adds each class's textbook names to its view. */
async function withBooks(views: ClassView[]): Promise<ClassView[]> {
  if (!views.length) return views;
  const rows = await db.select({ classCode: textbooks.classCode, id: textbooks.id, title: textbooks.title }).from(textbooks)
    .where(inArray(textbooks.classCode, views.map((v) => v.classCode))).orderBy(textbooks.createdAt, textbooks.id);
  return views.map((v) => {
    const books = rows.filter((r) => r.classCode === v.classCode).map((r) => ({ id: r.id, title: r.title }));
    return books.length ? { ...v, textbooks: books } : v;
  });
}

/** Registry first: if it fails, nothing is stored (flow A). */
export async function createClass(input: CreateInput, actor?: Actor): Promise<ClassView> {
  let code = newClassCode();
  while ((await db.select().from(classes).where(eq(classes.classCode, code))).length) code = newClassCode();
  const { textbook, ...details } = input;
  const teacherName = input.teacherName ?? (actor?.via === "session" ? actor.name : null);
  const book = textbook ? newTextbook(textbook) : null;
  try {
    await upsertClass(code, classMeta({ ...details, teacherName, section: details.section ?? null }, book ? [book] : []));
  } catch (e) {
    asUnavailable(e, "registry");
  }
  const [row] = await db.insert(classes).values({ classCode: code, ...details, teacherName }).returning();
  if (book) await db.insert(textbooks).values({ classCode: code, ...book });
  // The person who creates a class teaches it.
  if (actor?.via === "session") await db.insert(classMembers).values({ classCode: code, userId: actor.userId, role: "teacher" });
  return (await withBooks([toView(row)]))[0];
}

/** How many people and chapters each class holds, for the classes list. */
async function withCounts(rows: (typeof classes.$inferSelect)[]): Promise<ClassView[]> {
  if (!rows.length) return [];
  const codes = rows.map((r) => r.classCode);
  const members = await db.select({ classCode: classMembers.classCode, role: classMembers.role, n: count() })
    .from(classMembers).where(inArray(classMembers.classCode, codes)).groupBy(classMembers.classCode, classMembers.role);
  // count(column) skips nulls, so `published` counts the chapters that have a live version.
  const work = await db.select({ classCode: chapters.classCode, status: chapters.status, n: count(), published: count(chapters.publishedVersion) })
    .from(chapters).where(inArray(chapters.classCode, codes)).groupBy(chapters.classCode, chapters.status);
  const byClass = new Map<string, ClassCounts>(codes.map((c) => [c, { students: 0, staff: 0, chapters: 0, published: 0, drafting: 0, review: 0, failed: 0, planned: 0 }]));
  for (const m of members) byClass.get(m.classCode)![m.role === "student" ? "students" : "staff"] += m.n;
  for (const w of work) {
    const c = byClass.get(w.classCode)!;
    c.chapters += w.n;
    c.published += w.published;
    if (w.status === "drafting") c.drafting += w.n;
    else if (w.status === "draft_ready" || w.status === "in_review") c.review += w.n;
    else if (w.status === "failed") c.failed += w.n;
  }
  // People of one grade and section, counted once however many of its subjects they are in.
  const roster = await db.select({ classCode: classMembers.classCode, userId: classMembers.userId, role: classMembers.role }).from(classMembers)
    .where(inArray(classMembers.classCode, codes));
  const keys = new Map(rows.map((r) => [r.classCode, sectionKey(r)]));
  const sections = new Map<string, { students: Set<string>; staff: Set<string> }>();
  for (const m of roster) {
    const key = keys.get(m.classCode)!;
    const people = sections.get(key) ?? { students: new Set<string>(), staff: new Set<string>() };
    people[m.role === "student" ? "students" : "staff"].add(m.userId);
    sections.set(key, people);
  }
  for (const r of rows) {
    const people = sections.get(keys.get(r.classCode)!);
    Object.assign(byClass.get(r.classCode)!, { sectionStudents: people?.students.size ?? 0, sectionStaff: people?.staff.size ?? 0 });
  }
  // What a class will hold: every line of its textbooks, plus the added chapters that are on no textbook's list.
  const books = await db.select({ classCode: textbooks.classCode, id: textbooks.id, lines: textbooks.chapters }).from(textbooks).where(inArray(textbooks.classCode, codes));
  const placed = await db.select({ classCode: chapters.classCode, textbookId: chapters.textbookId }).from(chapters).where(inArray(chapters.classCode, codes));
  const listed = new Set(books.map((b) => `${b.classCode}/${b.id}`));
  for (const b of books) byClass.get(b.classCode)!.planned! += b.lines.length;
  for (const c of placed) if (!listed.has(`${c.classCode}/${c.textbookId}`)) byClass.get(c.classCode)!.planned! += 1;
  return withBooks(rows.map((r) => ({ ...toView(r), counts: byClass.get(r.classCode) })));
}

/** Admins see every class; teachers and reviewers see the classes they are staff of. */
export async function listClasses(actor?: Actor): Promise<ClassView[]> {
  if (!actor || actor.role === "admin") return withCounts(await db.select().from(classes).orderBy(desc(classes.createdAt)));
  const mine = (await db.select({ c: classMembers.classCode }).from(classMembers).where(eq(classMembers.userId, actor.userId))).map((r) => r.c);
  if (!mine.length) return [];
  return withCounts(await db.select().from(classes).where(inArray(classes.classCode, mine)).orderBy(desc(classes.createdAt)));
}

export async function getClassRow(classCode: string) {
  const [row] = await db.select().from(classes).where(eq(classes.classCode, classCode));
  if (!row) throw fail.notFound(`There is no class with code ${classCode}.`);
  return row;
}

export const getClass = async (classCode: string) => (await withBooks([toView(await getClassRow(classCode))]))[0];

/**
 * Deletes a class: its chapters, drafts, locks, learner questions and replies, and the class list. People keep their accounts.
 * Registry first, like createClass: if it cannot be reached nothing is deleted. A chapter that is being drafted or built
 * blocks it, because the pipeline would later write into a class that no longer exists.
 */
export async function deleteClass(classCode: string): Promise<{ chapters: number; people: number }> {
  await getClassRow(classCode);
  const busy = await db.select({ id: chapters.chapterId }).from(chapters).where(and(eq(chapters.classCode, classCode), inArray(chapters.status, ["drafting", "building"])));
  if (busy.length) throw fail.conflict("A chapter in this class is being drafted or built. Wait for it to finish, then delete the class.");
  try {
    await removeClass(classCode);
  } catch (e) {
    asUnavailable(e, "registry");
  }
  return db.transaction(async (tx) => {
    await tx.delete(replies).where(eq(replies.classCode, classCode));
    await tx.delete(events).where(eq(events.classCode, classCode));
    await tx.delete(locks).where(eq(locks.classCode, classCode));
    await tx.delete(drafts).where(eq(drafts.classCode, classCode));
    await tx.delete(downloads).where(eq(downloads.classCode, classCode));
    await tx.delete(textbooks).where(eq(textbooks.classCode, classCode));
    const gone = await tx.delete(chapters).where(eq(chapters.classCode, classCode)).returning({ id: chapters.chapterId });
    const people = await tx.delete(classMembers).where(eq(classMembers.classCode, classCode)).returning({ id: classMembers.userId });
    await tx.delete(classes).where(eq(classes.classCode, classCode));
    return { chapters: gone.length, people: people.length };
  });
}

export function assertClassCode(code: string) {
  if (errorsFor("common.schema.json#/$defs/ClassCode", code).length) throw fail.notFound(`There is no class with code ${code}.`);
}

export function assertChapterId(id: string) {
  if (errorsFor("common.schema.json#/$defs/ChapterId", id).length) throw fail.notFound(`There is no chapter called ${id}.`);
}
