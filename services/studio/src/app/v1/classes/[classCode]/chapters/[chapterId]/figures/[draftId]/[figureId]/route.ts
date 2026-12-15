import { route } from "@/lib/http";
import { figurePicture } from "@/lib/service/figures";

/** A picture from the textbook. It never changes for a given draft, so the browser may keep it. */
export const GET = route<{ classCode: string; chapterId: string; draftId: string; figureId: string }>(
  async (_req, { params }) => {
    const picture = await figurePicture(params.classCode, params.chapterId, params.draftId, params.figureId);
    return new Response(picture.data, { headers: { "Content-Type": picture.type, "Cache-Control": "private, max-age=86400" } });
  },
  { need: "member" },
);
