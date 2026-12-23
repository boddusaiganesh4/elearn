import { json, preflight, route } from "@/lib/http";
import { record } from "@/lib/auth/core";
import { publish, publishTargets } from "@/lib/service/publish";

type P = { classCode: string; chapterId: string };

/** Which other classes the chapter can be published to at the same time. */
export const GET = route<P>(async (_req, { params, actor }) => json(await publishTargets(params.classCode, params.chapterId, actor)), { need: "teacher" });
export const POST = route<P>(
  async (req, { params, actor }) => {
    const body = await req.json().catch(() => ({}));
    const result = await publish(params.classCode, params.chapterId, body, actor);
    await record(actor, "published", params, { version: result.version });
    for (const c of result.also) await record(actor, "published", { classCode: c.classCode, chapterId: params.chapterId }, { version: c.version, from: params.classCode });
    return json(result, 201);
  },
  { need: "teacher" },
);
export const OPTIONS = preflight(false);
