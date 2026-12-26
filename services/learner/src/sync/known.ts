/**
 * What this student has already come across, so that a subject or a chapter the teacher adds later can be told apart
 * (the bell's notifications). Kept on the phone only.
 */
import { db, updateProfile, type ClassRow, type Known } from "../db/db";
import { published, type Published } from "../lib/library";

const keyOf = (classCode: string, chapterId: string) => `${classCode}/${chapterId}`;

/** The classes as they are count as known, except chapters the teacher announced: those stay new until opened. */
const quiet = (rows: ClassRow[]) => rows.flatMap((r) => r.index.chapters.filter((c) => !c.announce).map((c) => keyOf(r.classCode, c.chapterId)));

/** Once, the first time this student's classes are all on the phone. */
export async function startKnown(): Promise<void> {
  await db.transaction("rw", db.profile, db.classes, async () => {
    const profile = await db.profile.get(1);
    const userId = profile?.account?.userId;
    if (!userId || profile.known?.userId === userId) return;
    const rows = await db.classes.toArray();
    await updateProfile({ known: { userId, classes: rows.map((r) => r.classCode), chapters: quiet(rows) } });
  });
}

/** The student opened a subject or a chapter. */
export async function markSeen({ classCode, chapterId }: { classCode?: string; chapterId?: string }): Promise<void> {
  await db.transaction("rw", db.profile, db.classes, async () => {
    const profile = await db.profile.get(1);
    const known = profile?.known;
    if (!known || known.userId !== profile.account?.userId) return;
    const rows = await db.classes.toArray();
    const classes = new Set(known.classes);
    const chapters = new Set(known.chapters);
    if (classCode && !classes.has(classCode)) {
      classes.add(classCode);
      for (const key of quiet(rows.filter((r) => r.classCode === classCode))) chapters.add(key);
    }
    for (const row of rows) if (row.index.chapters.some((c) => c.chapterId === chapterId)) chapters.add(keyOf(row.classCode, chapterId!));
    if (classes.size !== known.classes.length || chapters.size !== known.chapters.length) await updateProfile({ known: { userId: known.userId, classes: [...classes], chapters: [...chapters] } });
  });
}

/** Subjects added since, and chapters added to the other subjects and not opened yet, the newest first. */
export function newSince(rows: ClassRow[], known: Known, opened: Set<string>): { subjects: ClassRow[]; chapters: Published[] } {
  const classes = new Set(known.classes);
  const chapters = new Set(known.chapters);
  return {
    subjects: rows.filter((r) => !classes.has(r.classCode)),
    chapters: published(rows)
      .filter((p) => classes.has(p.row.classCode) && !chapters.has(keyOf(p.row.classCode, p.chapter.chapterId)) && !opened.has(p.chapter.chapterId))
      .sort((a, b) => b.chapter.publishedAt.localeCompare(a.chapter.publishedAt)),
  };
}
