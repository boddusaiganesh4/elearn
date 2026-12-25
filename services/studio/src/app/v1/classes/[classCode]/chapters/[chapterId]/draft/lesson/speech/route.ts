import { preflight, readJson, route } from "@/lib/http";
import { hearLessonLine } from "@/lib/service/draft";

type P = { classCode: string; chapterId: string };

/** The recording of one lesson line, for the teacher to hear. */
export const POST = route<P>(async (req, { params }) => {
  const clip = await hearLessonLine(params.classCode, params.chapterId, await readJson(req));
  return new Response(clip.data, { headers: { "Content-Type": clip.type, "Cache-Control": "private, no-store" } });
}, { need: "teacher" });
export const OPTIONS = preflight(false);
