import { json, route } from "@/lib/http";
import { auditCsv, countAudit, readAudit } from "@/lib/service/accounts";

/** The whole studio's activity log, for school admins. ?format=csv downloads it. */
export const GET = route(async (req) => {
  const q = new URL(req.url).searchParams;
  const rows = await readAudit({ limit: Number(q.get("limit")) || undefined, offset: Number(q.get("offset")) || undefined });
  if (q.get("format") === "csv") {
    return new Response(auditCsv(rows), { headers: { "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": 'attachment; filename="activity.csv"' } });
  }
  return json(rows, 200, { "X-Total-Count": String(await countAudit()) });
}, { admin: true });
