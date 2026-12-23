import { and, eq } from "drizzle-orm";
import { db } from "@/db";
import { events } from "@/db/schema";
import { fail } from "@/lib/http";
import { suggestNote, suggestReply } from "@/lib/clients/pipeline";
import { readDraft } from "@/lib/service/draft";
import { aiProblem } from "@/lib/service/ai-problem";
import { paragraphTexts } from "@/lib/service/mindmap";
import { getClassRow } from "@/lib/service/classes";

/**
 * Insights v2 (plan 5.3) suggestions. Each is a draft for the teacher to edit; nothing is saved or sent to a learner here.
 */

export async function suggestReplyFor(classCode: string, eventId: string): Promise<{ answer: string; paragraphIds: string[] }> {
  await getClassRow(classCode);
  const [ev] = await db
    .select({ chapterId: events.chapterId, payload: events.payload })
    .from(events)
    .where(and(eq(events.eventId, eventId), eq(events.classCode, classCode), eq(events.type, "question_escalated")));
  if (!ev) throw fail.notFound("There is no escalated question with that id in this class.");
  const draft = await readDraft(classCode, ev.chapterId).catch(() => {
    throw fail.conflict("The chapter this question was asked in has no draft in this class, so there is nothing to answer from.");
  });
  const p = ev.payload as { questionText: string; paragraphIds?: string[] };
  try {
    return await suggestReply({
      language: draft.content.targetLanguage,
      title: draft.content.title?.target ?? "",
      paragraphs: paragraphTexts(draft),
      question: p.questionText.slice(0, 500),
      paragraphIds: (p.paragraphIds ?? []).slice(0, 20),
    });
  } catch (e) {
    throw aiProblem(e, "reply");
  }
}

export async function suggestNoteFor(classCode: string, chapterId: string, body: unknown): Promise<{ note: string; paragraphIds: string[] }> {
  const b = (body ?? {}) as { quizId?: unknown; optionId?: unknown };
  const draft = await readDraft(classCode, chapterId);
  const item = draft.study.quiz.find((q) => q.id === b.quizId);
  if (!item) throw fail.validation("That quiz question is not in the latest draft.", [{ path: "/quizId", message: "not found" }]);
  if (!item.options.some((o) => o.id === b.optionId) || b.optionId === item.correctOptionId) {
    throw fail.validation("Pick a wrong option of that question.", [{ path: "/optionId", message: "must be a wrong option" }]);
  }
  try {
    return await suggestNote({
      language: draft.content.targetLanguage,
      title: draft.content.title?.target ?? "",
      paragraphs: paragraphTexts(draft),
      question: item.stem,
      options: item.options.map((o) => ({ id: o.id, text: o.text })),
      correctOptionId: item.correctOptionId,
      wrongOptionId: b.optionId as string,
    });
  } catch (e) {
    throw aiProblem(e, "note");
  }
}
