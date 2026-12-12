import { json, route } from "@/lib/http";
import { record } from "@/lib/auth/core";
import { restartChapter } from "@/lib/service/flow";

/** Start the chapter again from the Sources step. */
export const POST = route<{ classCode: string; chapterId: string }>(
  async (_req, { params, actor }) => {
    const chapter = await restartChapter(params.classCode, params.chapterId, actor);
    await record(actor, "chapter_restarted", params);
    return json(chapter);
  },
  { need: "teacher" },
);
