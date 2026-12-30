import { and, eq, inArray, isNull } from "drizzle-orm";
import { db } from "@/db";
import { classes, classMembers, users } from "@/db/schema";
import { chapterEmail } from "@/lib/emails";
import { env } from "@/lib/env";
import { log } from "@/lib/log";
import { madeUpAddress, mailConfigured, sendMail, type Mail } from "@/lib/mail";
import { inBackground } from "@/lib/service/accounts";

/**
 * Tells students by email that their teacher published a chapter. One message for each student, even one who is in two
 * of the classes; `to` is in the order the classes are preferred. Answers with how many students are being emailed.
 */
export async function emailChapter(input: {
  to: { classCode: string; updated: boolean }[];
  chapterId: string;
  title: string;
  note?: string;
  cover?: string;
  /** Who published it, when a person did. */
  teacher?: string;
}): Promise<number> {
  if (!input.to.length) return 0;
  const codes = input.to.map((x) => x.classCode);
  const members = await db.select({ userId: users.id, name: users.name, email: users.email, classCode: classMembers.classCode })
    .from(classMembers).innerJoin(users, eq(users.id, classMembers.userId))
    .where(and(inArray(classMembers.classCode, codes), eq(classMembers.role, "student"), isNull(users.disabledAt)));
  const rows = await db.select().from(classes).where(inArray(classes.classCode, codes));
  const url = `${env().learnerOrigin}/#/chapter/${encodeURIComponent(input.chapterId)}`;

  const mails: Mail[] = [];
  const seen = new Set<string>();
  for (const { classCode, updated } of input.to) {
    const c = rows.find((r) => r.classCode === classCode);
    if (!c) continue;
    for (const s of members) {
      if (s.classCode !== classCode || seen.has(s.userId)) continue;
      seen.add(s.userId);
      if (madeUpAddress(s.email)) continue;
      mails.push(chapterEmail(s.email, {
        name: s.name, url, updated,
        title: input.title,
        subject: c.subject,
        // A grade with a section is one class to a student, whichever subject it is.
        className: c.section?.trim() ? `Class ${c.grade} – ${c.section.trim()}` : c.name,
        teacher: input.teacher || c.teacherName || undefined,
        note: input.note,
        cover: input.cover,
        lang: c.language,
      }));
    }
  }

  const real = mailConfigured();
  // Without mail settings, local mode still prints them on the console, so the flow can be tried.
  if (mails.length && (real || !env().production)) {
    inBackground("new chapter", async () => {
      let failed = 0;
      for (const m of mails) if ((await sendMail(m)) === "failed") failed++;
      if (failed) log("error", "some new-chapter emails could not be sent", undefined, { failed, of: mails.length, chapterId: input.chapterId });
    });
  }
  return real ? mails.length : 0;
}
