import { route } from "@/lib/http";
import { sourcePage } from "@/lib/service/sources";

/** A picture of one page of an uploaded file. A source never changes, so the browser may keep it. */
export const GET = route<{ classCode: string; chapterId: string; sourceId: string; page: string }>(
  async (_req, { params }) => {
    const picture = await sourcePage(params.classCode, params.chapterId, params.sourceId, params.page);
    return new Response(picture.data, { headers: { "Content-Type": picture.type, "Cache-Control": "private, max-age=86400" } });
  },
  { need: "member" },
);
