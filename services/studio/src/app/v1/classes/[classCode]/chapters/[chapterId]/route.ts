import { json, route } from "@/lib/http";
import { record } from "@/lib/auth/core";
import { deleteChapter, getChapter } from "@/lib/service/chapters";
import { syncChapter } from "@/lib/service/flow";

type P = { classCode: string; chapterId: string };

/** Also refreshes a running job, so the UI is current even between background polls. */
export const GET = route<P>(async (_req, { params }) => {
  await getChapter(params.classCode, params.chapterId);
  await syncChapter(params.classCode, params.chapterId);
  return json(await getChapter(params.classCode, params.chapterId));
}, { need: "member" });

/** Deletes the chapter and its drafts and learner questions, and takes its packs out of the registry. A teacher of the class or an admin. */
export const DELETE = route<P>(async (_req, { params, actor }) => {
  const { title } = await deleteChapter(params.classCode, params.chapterId);
  await record(actor, "chapter_deleted", params, { title });
  return new Response(null, { status: 204 });
}, { need: "teacher" });
