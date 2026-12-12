import crypto from "node:crypto";
import { count, desc, eq, inArray } from "drizzle-orm";
import { db } from "@/db";
import { chapters, classes, classMembers } from "@/db/schema";
import type { Actor } from "@/lib/auth/core";
import { fail } from "@/lib/http";
import { errorsFor, type FieldError } from "@/lib/schemas";
import { upsertClass } from "@/lib/clients/registry";
import { asUnavailable } from "@/lib/upstream";
import type { ClassCounts, ClassView } from "@/lib/types";

const ALPHABET = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";

export function newClassCode(): string {
  let code = "";
  for (const b of crypto.randomBytes(6)) code += ALPHABET[b % ALPHABET.length];
  return code;
}

type CreateInput = { name: string; subject: string; grade: number; language: string; teacherName?: string };

export function parseCreateClass(body: unknown): CreateInput {
  const b = (body ?? {}) as Record<string, unknown>;
  const errors: FieldError[] = [];
  for (const key of ["name", "subject"] as const) {
    if (typeof b[key] !== "string" || !(b[key] as string).trim()) errors.push({ path: `/${key}`, message: "is required" });
  }
  if (!Number.isInteger(b.grade) || (b.grade as number) < 1 || (b.grade as number) > 12) errors.push({ path: "/grade", message: "must be a whole number from 1 to 12" });
  errors.push(...errorsFor("common.schema.json#/$defs/TargetLanguageCode", b.language).map((e) => ({ path: "/language", message: e.message })));
  if (b.teacherName !== undefined && typeof b.teacherName !== "string") errors.push({ path: "/teacherName", message: "must be text" });
  const extra = Object.keys(b).filter((k) => !["name", "subject", "grade", "language", "teacherName"].includes(k));
  for (const k of extra) errors.push({ path: `/${k}`, message: "is not allowed" });
  if (errors.length) throw fail.validation("The class details are not valid.", errors);
  return {
    name: (b.name as string).trim(),
    subject: (b.subject as string).trim(),
    grade: b.grade as number,
    language: b.language as string,
    teacherName: typeof b.teacherName === "string" && b.teacherName.trim() ? b.teacherName.trim() : undefined,
  };
}

const toView = (r: typeof classes.$inferSelect): ClassView => ({
  classCode: r.classCode,
  name: r.name,
  subject: r.subject,
  grade: r.grade,
  language: r.language,
  ...(r.teacherName ? { teacherName: r.teacherName } : {}),
  createdAt: r.createdAt.toISOString(),
});

/** Registry first: if it fails, nothing is stored (flow A). */
export async function createClass(input: CreateInput, actor?: Actor): Promise<ClassView> {
  let code = newClassCode();
  while ((await db.select().from(classes).where(eq(classes.classCode, code))).length) code = newClassCode();
  try {
    await upsertClass(code, input);
  } catch (e) {
    asUnavailable(e, "registry");
  }
  const teacherName = input.teacherName ?? (actor?.via === "session" ? actor.name : null);
  const [row] = await db.insert(classes).values({ classCode: code, ...input, teacherName }).returning();
  // The person who creates a class teaches it.
  if (actor?.via === "session") await db.insert(classMembers).values({ classCode: code, userId: actor.userId, role: "teacher" });
  return toView(row);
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
  const byClass = new Map<string, ClassCounts>(codes.map((c) => [c, { students: 0, staff: 0, chapters: 0, published: 0, drafting: 0, review: 0, failed: 0 }]));
  for (const m of members) byClass.get(m.classCode)![m.role === "student" ? "students" : "staff"] += m.n;
  for (const w of work) {
    const c = byClass.get(w.classCode)!;
    c.chapters += w.n;
    c.published += w.published;
    if (w.status === "drafting") c.drafting += w.n;
    else if (w.status === "draft_ready" || w.status === "in_review") c.review += w.n;
    else if (w.status === "failed") c.failed += w.n;
  }
  return rows.map((r) => ({ ...toView(r), counts: byClass.get(r.classCode) }));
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

export const getClass = async (classCode: string) => toView(await getClassRow(classCode));

export function assertClassCode(code: string) {
  if (errorsFor("common.schema.json#/$defs/ClassCode", code).length) throw fail.notFound(`There is no class with code ${code}.`);
}

export function assertChapterId(id: string) {
  if (errorsFor("common.schema.json#/$defs/ChapterId", id).length) throw fail.notFound(`There is no chapter called ${id}.`);
}
