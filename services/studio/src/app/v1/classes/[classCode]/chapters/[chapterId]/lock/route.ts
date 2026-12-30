import { json, noContent, readJson, route } from "@/lib/http";
import { acquireLock, releaseLock } from "@/lib/service/draft";

type P = { classCode: string; chapterId: string };

export const POST = route<P>(async (req, { params, actor }) => {
  const body = (await readJson(req)) as { holder?: unknown; takeOver?: unknown } | null;
  return json(await acquireLock(params.classCode, params.chapterId, body?.holder, actor, body?.takeOver === true));
}, { need: "teacher" });
export const DELETE = route<P>(async (req, { params }) => {
  await releaseLock(params.classCode, params.chapterId, new URL(req.url).searchParams.get("holder"));
  return noContent();
}, { need: "teacher" });
