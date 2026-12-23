/** Questions to the teacher: the one place that turns a tap on Send into an event (plan phase 5). */
import { db, type QuestionRow } from "../db/db";
import { recordEvent, syncNow, type EventContext } from "../sync/outbox";

export const QUESTION_MAX = 500;
/** How much of the message being answered goes to the teacher with a reply. */
const QUOTE_MAX = 80;

/** The server has no field for "in reply to", so the teacher reads the quoted message as the first line. */
export function withQuote(text: string, quoted?: string): string {
  if (!quoted) return text.slice(0, QUESTION_MAX);
  const flat = quoted.replace(/\s+/g, " ").trim();
  const short = flat.length > QUOTE_MAX ? `${flat.slice(0, QUOTE_MAX).trimEnd()}…` : flat;
  return `↩ “${short}”\n${text}`.slice(0, QUESTION_MAX);
}

export interface Question {
  text: string;
  paragraphIds?: string[];
  tutorAnswerShown?: boolean;
  replyTo?: QuestionRow["replyTo"];
}

/**
 * Queues the question and keeps a copy for the chat; it goes now, or when the phone is next online. Call this only
 * from a tap on Send. False when there is no teacher to send to (a chapter opened from a file) or nothing to say.
 */
export async function sendQuestion(ctx: EventContext, q: Question): Promise<boolean> {
  const text = q.text.trim().slice(0, QUESTION_MAX);
  if (!text) return false;
  const paragraphIds = q.paragraphIds?.length ? q.paragraphIds : undefined;
  // One transaction, so a send already on its way cannot finish before the copy exists.
  const queued = await db.transaction("rw", [db.profile, db.outbox, db.questions], async () => {
    const event = await recordEvent(
      "question_escalated",
      { questionText: withQuote(text, q.replyTo?.text), consent: true, tutorAnswerShown: !!q.tutorAnswerShown, ...(paragraphIds ? { paragraphIds } : {}) },
      ctx,
    );
    if (!event) return false;
    await db.questions.put({ id: event.eventId, chapterId: ctx.chapterId, paragraphIds, text, status: "waiting", createdAt: event.occurredAt, replyTo: q.replyTo });
    return true;
  });
  if (queued) void syncNow(ctx.classCode);
  return queued;
}
