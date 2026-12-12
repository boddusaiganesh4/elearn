import { fail } from "@/lib/http";
import { getSourceInfo, getSourceLayout, getSourcePage } from "@/lib/clients/pipeline";
import { getChapterRow, upstreamToApi } from "@/lib/service/chapters";
import { UpstreamError } from "@/lib/upstream";
import type { SourceView } from "@/lib/types";

/** The chapter's uploaded files, oldest first. */
export async function listSources(classCode: string, chapterId: string): Promise<SourceView[]> {
  const row = await getChapterRow(classCode, chapterId);
  return Promise.all(row.sourceIds.map(async (sourceId, i) => {
    const latest = i === row.sourceIds.length - 1;
    try {
      const s = await getSourceInfo(sourceId);
      return { sourceId, latest, filename: s.filename, pages: s.pages, bytes: s.bytes, kind: s.kind };
    } catch (e) {
      if (e instanceof UpstreamError && e.problem.status === 404) return { sourceId, latest };
      return upstreamToApi(e);
    }
  }));
}

/** Only a file of this chapter may be looked at: source ids are not secrets on their own. */
async function pageOf(classCode: string, chapterId: string, sourceId: string, page: string): Promise<number> {
  const row = await getChapterRow(classCode, chapterId);
  const n = /^[1-9]\d{0,4}$/.test(page) ? Number(page) : 0;
  if (!row.sourceIds.includes(sourceId) || !n) throw fail.notFound("This chapter has no such page.");
  return n;
}

async function fromPipeline<T>(load: () => Promise<T>): Promise<T> {
  try {
    return await load();
  } catch (e) {
    if (e instanceof UpstreamError && e.problem.status === 404) throw fail.notFound("This chapter has no such page.");
    return upstreamToApi(e);
  }
}

export async function sourcePage(classCode: string, chapterId: string, sourceId: string, page: string) {
  const n = await pageOf(classCode, chapterId, sourceId, page);
  return fromPipeline(() => getSourcePage(sourceId, n));
}

export async function sourceLayout(classCode: string, chapterId: string, sourceId: string, page: string) {
  const n = await pageOf(classCode, chapterId, sourceId, page);
  return fromPipeline(() => getSourceLayout(sourceId, n));
}
