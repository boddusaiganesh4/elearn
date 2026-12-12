import { json, route } from "@/lib/http";
import { auditCsv, countAudit, readAudit } from "@/lib/service/accounts";

/** The class activity log. ?format=csv downloads it. */
export const GET = route<{ classCode: string }>(async (req, { params }) => {
  const q = new URL(req.url).searchParams;
  const rows = await readAudit({ classCode: params.classCode, limit: Number(q.get("limit")) || undefined, offset: Number(q.get("offset")) || undefined });
  if (q.get("format") === "csv") {
    return new Response(auditCsv(rows), {
      headers: { "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": `attachment; filename="activity-${params.classCode}.csv"` },
    });
  }
  return json(rows, 200, { "X-Total-Count": String(await countAudit(params.classCode)) });
}, { need: "teacher" });
