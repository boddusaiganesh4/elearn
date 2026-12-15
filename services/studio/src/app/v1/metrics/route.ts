import { count, sql } from "drizzle-orm";
import { db } from "@/db";
import { chapters, users } from "@/db/schema";
import { route } from "@/lib/http";
import { gauge, render } from "@/lib/metrics";

/** Prometheus text. Counts only. Behind the reverse proxy this path is not published. */
export const GET = route(async () => {
  let extra: string[] = [];
  try {
    await db.execute(sql`select 1`);
    const byStatus = await db.select({ k: chapters.status, n: count() }).from(chapters).groupBy(chapters.status);
    const byRole = await db.select({ k: users.role, n: count() }).from(users).groupBy(users.role);
    extra = [
      ...gauge("studio_database_up", "1 when the database answers.", [{ value: 1 }]),
      ...gauge("studio_chapters", "Chapters by stage.", byStatus.map((r) => ({ labels: { status: r.k }, value: Number(r.n) }))),
      ...gauge("studio_accounts", "Accounts by role.", byRole.map((r) => ({ labels: { role: r.k }, value: Number(r.n) }))),
    ];
  } catch {
    extra = gauge("studio_database_up", "1 when the database answers.", [{ value: 0 }]);
  }
  return new Response(render(extra), { headers: { "Content-Type": "text/plain; version=0.0.4; charset=utf-8", "Cache-Control": "no-store" } });
}, { public: true });
