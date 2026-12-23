import crypto from "node:crypto";
import { and, count, eq, gte, sql } from "drizzle-orm";
import { db } from "@/db";
import { chapters, classMembers, downloads } from "@/db/schema";
import { membershipOf, type Actor } from "@/lib/auth/core";
import { env } from "@/lib/env";
import { fail } from "@/lib/http";
import { errorsFor, type FieldError } from "@/lib/schemas";

const TOKEN_SECONDS = 60 * 60;

/**
 * A short-lived token a member of a class sends to the registry while downloading its restricted chapters (plan 3.5):
 * "v1.{classCode}.{expires}.{HMAC}", signed with the secret the registry also holds.
 */
export async function downloadToken(actor: Actor, body: unknown): Promise<{ token: string; expiresAt: string }> {
  const classCode = (body as { classCode?: unknown } | null)?.classCode;
  const errors = errorsFor("common.schema.json#/$defs/ClassCode", classCode).map((e) => ({ path: "/classCode", message: e.message }));
  if (errors.length) throw fail.validation("The class code is not valid.", errors);
  const code = classCode as string;
  if (actor.via !== "session" || !(await membershipOf(actor, code))) throw fail.notFound(`There is no class with code ${code}.`);
  const secret = env().downloadTokenSecret;
  if (!secret) throw fail.upstream("Downloads of this chapter are not set up on this server.");
  const expires = Math.floor(Date.now() / 1000) + TOKEN_SECONDS;
  const signed = `v1.${code}.${expires}`;
  const signature = crypto.createHmac("sha256", secret).update(signed).digest("hex");
  return { token: `${signed}.${signature}`, expiresAt: new Date(expires * 1000).toISOString() };
}

/** A signed-in learner app says it finished downloading a chapter. Kept: who, which chapter, which version, when. */
export async function reportDownload(actor: Actor, body: unknown): Promise<void> {
  const b = (body ?? {}) as Record<string, unknown>;
  const errors: FieldError[] = [
    ...errorsFor("common.schema.json#/$defs/ClassCode", b.classCode).map((e) => ({ path: "/classCode", message: e.message })),
    ...errorsFor("common.schema.json#/$defs/ChapterId", b.chapterId).map((e) => ({ path: "/chapterId", message: e.message })),
    ...errorsFor("common.schema.json#/$defs/Version", b.version).map((e) => ({ path: "/version", message: e.message })),
  ];
  if (errors.length) throw fail.validation("The download report is not valid.", errors);
  const { classCode, chapterId, version } = b as { classCode: string; chapterId: string; version: number };
  if (actor.via !== "session") return;
  if (!(await membershipOf(actor, classCode))) throw fail.notFound(`There is no class with code ${classCode}.`);
  // A chapter the teacher has since deleted has nobody to count it for: accepted, and nothing is kept.
  const [row] = await db.select({ id: chapters.chapterId }).from(chapters).where(and(eq(chapters.classCode, classCode), eq(chapters.chapterId, chapterId)));
  if (!row) return;
  await db.insert(downloads).values({ classCode, chapterId, userId: actor.userId, version })
    .onConflictDoUpdate({
      target: [downloads.classCode, downloads.chapterId, downloads.userId],
      set: { version: sql`greatest(${downloads.version}, excluded.version)`, at: new Date() },
    });
}

/** How many of the class's students have this version (or a newer one) of a chapter. */
export async function delivery(classCode: string, chapterId: string, version: number): Promise<{ have: number; students: number }> {
  const student = and(eq(classMembers.classCode, classCode), eq(classMembers.role, "student"));
  const [all] = await db.select({ n: count() }).from(classMembers).where(student);
  const [got] = await db.select({ n: count() }).from(downloads)
    .innerJoin(classMembers, and(eq(classMembers.classCode, downloads.classCode), eq(classMembers.userId, downloads.userId)))
    .where(and(student, eq(downloads.chapterId, chapterId), gte(downloads.version, version)));
  return { have: got?.n ?? 0, students: all?.n ?? 0 };
}
