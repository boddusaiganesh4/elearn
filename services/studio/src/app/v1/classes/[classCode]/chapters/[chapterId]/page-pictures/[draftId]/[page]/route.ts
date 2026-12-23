import { preflight, route } from "@/lib/http";
import { pagePicture } from "@/lib/service/figures";

type P = { classCode: string; chapterId: string; draftId: string; page: string };

export const GET = route<P>(async (_req, { params }) => {
  const picture = await pagePicture(params.classCode, params.chapterId, params.draftId, Number(params.page));
  return new Response(picture.data, { headers: { "Content-Type": picture.type, "Cache-Control": "private, max-age=3600" } });
}, { need: "member" });
export const OPTIONS = preflight(false);
