import { db, type ReplyRow } from "../db/db";
import { chapterPath } from "./router";
import { useApp } from "./app";
import { useLive } from "./hooks";

/**
 * Replies from the teacher that the student has not read yet, and where to read them: the teacher chat, at the oldest
 * unread reply. The chat opens inside the chapter the question was asked in, or else the one studied last.
 */
export function useReplies(): { unseen: number; to: string; first?: ReplyRow } {
  const app = useApp();
  const unread = useLive(async () => (await db.replies.filter((r) => !r.seen).toArray()).sort((a, b) => a.repliedAt.localeCompare(b.repliedAt)), [], []);
  const first = unread[0]?.eventId;
  const asked = useLive(async () => (first ? (await db.questions.get(first))?.chapterId : undefined), [first], undefined);
  const recent = useLive(async () => (await db.progress.toArray()).filter((p) => p.lastOpenedAt).sort((a, b) => (b.lastOpenedAt ?? "").localeCompare(a.lastOpenedAt ?? ""))[0]?.chapterId, [], undefined);
  const chapter = [asked, recent].find((id) => app.packs.some((p) => p.chapterId === id)) ?? app.packs[0]?.chapterId;
  return { unseen: unread.length, first: unread[0], to: chapter ? chapterPath(chapter, "teacher", { m: first }) : "/" };
}
