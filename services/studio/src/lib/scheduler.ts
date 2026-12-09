import { env } from "@/lib/env";
import { log } from "@/lib/log";
import { pollAll } from "@/lib/service/flow";
import { purgeOldEvents } from "@/lib/service/events";

const g = globalThis as typeof globalThis & { __studioScheduler?: boolean };

/** Background work: poll pipeline jobs every 2 s, purge old events daily. Started once per server process. */
export function startScheduler() {
  if (g.__studioScheduler) return;
  g.__studioScheduler = true;
  let busy = false;
  setInterval(async () => {
    if (busy) return;
    busy = true;
    try {
      await pollAll();
    } catch {
      log("warn", "poll cycle failed");
    } finally {
      busy = false;
    }
  }, env().pollIntervalMs).unref();
  const purge = async () => {
    try {
      const n = await purgeOldEvents();
      if (n) log("info", "purged old events", undefined, { count: n });
    } catch {
      log("warn", "event purge failed");
    }
  };
  setInterval(purge, 24 * 3600 * 1000).unref();
  void purge();
}
