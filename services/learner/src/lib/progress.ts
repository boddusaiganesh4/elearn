/** How much of a chapter has been read: the paragraphs that were on the screen long enough, never the scroll position. */
import type { ProgressRow } from "../db/db";

/**
 * The paragraphs read so far. Progress saved by older versions has only the last position: everything up to it counts,
 * so an update never takes progress away.
 */
export function paragraphsRead(progress: Pick<ProgressRow, "seen" | "lastParagraph"> | undefined, ids: string[]): Set<string> {
  if (progress?.seen) return new Set(progress.seen);
  const last = progress?.lastParagraph ? ids.indexOf(progress.lastParagraph) : -1;
  return new Set(ids.slice(0, last + 1));
}

/** 0 to 100, counting only paragraphs this version of the chapter still has. */
export function percentRead(progress: Pick<ProgressRow, "seen" | "lastParagraph"> | undefined, ids: string[]): number {
  if (!ids.length) return 0;
  const read = paragraphsRead(progress, ids);
  return Math.round((ids.filter((id) => read.has(id)).length / ids.length) * 100);
}
