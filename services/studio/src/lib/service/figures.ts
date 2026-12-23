import { and, eq, sql } from "drizzle-orm";
import { db } from "@/db";
import { drafts } from "@/db/schema";
import { fail } from "@/lib/http";
import { getDraftFigure, getDraftPagePicture } from "@/lib/clients/pipeline";
import { getChapterRow, upstreamToApi } from "@/lib/service/chapters";
import { UpstreamError } from "@/lib/upstream";

const missing = () => fail.notFound("This chapter has no picture for that figure.");

/** Draft ids are not secrets on their own: a picture is served only for a draft of this chapter. */
async function ownsDraft(classCode: string, chapterId: string, draftId: string): Promise<boolean> {
  await getChapterRow(classCode, chapterId);
  const [own] = await db
    .select({ revision: drafts.revision })
    .from(drafts)
    .where(and(eq(drafts.classCode, classCode), eq(drafts.chapterId, chapterId), sql`${drafts.body}->>'draftId' = ${draftId}`))
    .limit(1);
  return !!own;
}

/** The picture of one page of the book, for a draft of this chapter. */
export async function pagePicture(classCode: string, chapterId: string, draftId: string, page: number) {
  const gone = () => fail.notFound("This chapter has no picture of that page.");
  if (!(await ownsDraft(classCode, chapterId, draftId)) || !Number.isInteger(page) || page < 1) throw gone();
  try {
    return await getDraftPagePicture(draftId, page);
  } catch (e) {
    if (e instanceof UpstreamError && e.problem.status === 404) throw gone();
    return upstreamToApi(e);
  }
}

export async function figurePicture(classCode: string, chapterId: string, draftId: string, figureId: string) {
  if (!(await ownsDraft(classCode, chapterId, draftId)) || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(figureId)) throw missing();
  try {
    return await getDraftFigure(draftId, figureId);
  } catch (e) {
    if (e instanceof UpstreamError && e.problem.status === 404) throw missing();
    return upstreamToApi(e);
  }
}
