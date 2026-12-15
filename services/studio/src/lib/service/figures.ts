import { and, eq, sql } from "drizzle-orm";
import { db } from "@/db";
import { drafts } from "@/db/schema";
import { fail } from "@/lib/http";
import { getDraftFigure } from "@/lib/clients/pipeline";
import { getChapterRow, upstreamToApi } from "@/lib/service/chapters";
import { UpstreamError } from "@/lib/upstream";

const missing = () => fail.notFound("This chapter has no picture for that figure.");

/** The picture of a figure, only for a draft of this chapter: draft ids are not secrets on their own. */
export async function figurePicture(classCode: string, chapterId: string, draftId: string, figureId: string) {
  await getChapterRow(classCode, chapterId);
  const [own] = await db
    .select({ revision: drafts.revision })
    .from(drafts)
    .where(and(eq(drafts.classCode, classCode), eq(drafts.chapterId, chapterId), sql`${drafts.body}->>'draftId' = ${draftId}`))
    .limit(1);
  if (!own || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(figureId)) throw missing();
  try {
    return await getDraftFigure(draftId, figureId);
  } catch (e) {
    if (e instanceof UpstreamError && e.problem.status === 404) throw missing();
    return upstreamToApi(e);
  }
}
