import { json, readJson, route } from "@/lib/http";
import { proposeBranch } from "@/lib/service/mindmap";

/** Propose a regenerated mind-map branch. Spends AI quota, so teachers only; nothing is saved. */
export const POST = route<{ classCode: string; chapterId: string }>(
  async (req, { params }) => json(await proposeBranch(params.classCode, params.chapterId, await readJson(req))),
  { need: "teacher" },
);
