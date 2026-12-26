import { db, type ReplyRow } from "../db/db";
import { chapterPath } from "./router";
import { useApp } from "./app";
import { useLive } from "./hooks";

/**
 * Replies from the teacher that the student has not read yet, and where to read them: the teacher chat, at the oldest
 * unread reply. The chat opens inside the chapter the question was asked in, or else the one studied last.
 * `chat` is the Ask page (Tutor and My teacher) of the chapter studied last, when a chapter is on the phone.
 * `list` is every unread reply, the newest first, and `at` is where one of them is read.
 */
export function useReplies(): { unseen: number; to: string; first?: ReplyRow; chat?: string; list: ReplyRow[]; at: (reply: ReplyRow) => string } {
  const app = useApp();
  const unread = useLive(async () => (await db.replies.filter((r) => !r.seen).toArray()).sort((a, b) => a.repliedAt.localeCompare(b.repliedAt)), [], []);
  const first = unread[0]?.eventId;
  const asked = useLive(async () => (first ? (await db.questions.get(first))?.chapterId : undefined), [first], undefined);
  const recent = useLive(async () => (await db.progress.toArray()).filter((p) => p.lastOpenedAt).sort((a, b) => (b.lastOpenedAt ?? "").localeCompare(a.lastOpenedAt ?? ""))[0]?.chapterId, [], undefined);
  const onPhone = (id: string | undefined) => app.packs.some((p) => p.chapterId === id);
  const chapter = [asked, recent].find(onPhone) ?? app.packs[0]?.chapterId;
  const studied = onPhone(recent) ? recent : app.packs[0]?.chapterId;
  // In a chapter of the reply's own class if the phone has one, so the chat names the right teacher.
  const at = (reply: ReplyRow) => {
    const where = app.packs.find((p) => p.classCode === reply.classCode)?.chapterId ?? chapter;
    return where ? chapterPath(where, "teacher", { m: reply.eventId }) : "/";
  };
  return { unseen: unread.length, first: unread[0], to: chapter ? chapterPath(chapter, "teacher", { m: first }) : "/", chat: studied ? chapterPath(studied, "ask") : undefined, list: [...unread].reverse(), at };
}
