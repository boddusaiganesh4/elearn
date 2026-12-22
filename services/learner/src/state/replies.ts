import { db } from "../db/db";
import { chapterPath } from "./router";
import { useApp } from "./app";
import { useLive } from "./hooks";

/**
 * Replies from the teacher that the student has not read yet, and where to read them: the Ask tab of the chapter
 * studied last (a reply is about a question asked in some chapter of this class).
 */
export function useReplies(): { unseen: number; to: string } {
  const app = useApp();
  const unseen = useLive(() => db.replies.filter((r) => !r.seen).count(), [], 0);
  const recent = useLive(async () => (await db.progress.toArray()).filter((p) => p.lastOpenedAt).sort((a, b) => (b.lastOpenedAt ?? "").localeCompare(a.lastOpenedAt ?? ""))[0]?.chapterId, [], undefined);
  const chapter = app.packs.find((p) => p.chapterId === recent)?.chapterId ?? app.packs[0]?.chapterId;
  return { unseen, to: chapter ? chapterPath(chapter, "ask") : "/" };
}
