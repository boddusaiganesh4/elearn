import { json, readJson, route } from "@/lib/http";
import { suggestNoteFor } from "@/lib/service/suggest";

/** An AI-drafted misconception note for a wrong quiz option. Spends quota, so teachers only; nothing is saved. */
export const POST = route<{ classCode: string; chapterId: string }>(
  async (req, { params }) => json(await suggestNoteFor(params.classCode, params.chapterId, await readJson(req))),
  { need: "teacher" },
);
