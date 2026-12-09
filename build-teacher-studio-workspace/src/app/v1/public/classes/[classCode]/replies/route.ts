import { json, preflight, route } from "@/lib/http";
import { publicReplies } from "@/lib/service/events";

export const GET = route<{ classCode: string }>(
  async (req, { params }) => {
    const q = new URL(req.url).searchParams;
    return json(await publicReplies(params.classCode, q.get("learnerId"), q.get("since")));
  },
  { public: true },
);
export const OPTIONS = preflight(true);
