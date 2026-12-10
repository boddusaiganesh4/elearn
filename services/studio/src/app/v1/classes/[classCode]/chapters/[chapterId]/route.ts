import { json, route } from "@/lib/http";
import { getChapter } from "@/lib/service/chapters";
import { syncChapter } from "@/lib/service/flow";

type P = { classCode: string; chapterId: string };

/** Also refreshes a running job, so the UI is current even between background polls. */
export const GET = route<P>(async (_req, { params }) => {
  await getChapter(params.classCode, params.chapterId);
  await syncChapter(params.classCode, params.chapterId);
  return json(await getChapter(params.classCode, params.chapterId));
}, { need: "member" });
