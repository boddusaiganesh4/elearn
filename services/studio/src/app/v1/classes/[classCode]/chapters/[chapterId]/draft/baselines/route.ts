import { json, route } from "@/lib/http";
import { baselines } from "@/lib/service/draft";

/** The AI draft and the last published draft as sentence texts, so the review canvas can show what the teacher changed. */
export const GET = route<{ classCode: string; chapterId: string }>(
  async (_req, { params }) => json(await baselines(params.classCode, params.chapterId)),
  { need: "member" },
);
