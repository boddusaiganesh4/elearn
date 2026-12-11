export async function register() {
  if (process.env.NEXT_RUNTIME === "nodejs") {
    const { startScheduler } = await import("@/lib/scheduler");
    startScheduler();
    // No active admin yet: create one from ADMIN_EMAIL / ADMIN_PASSWORD (local mode has a built-in default).
    const { ensureAdmin } = await import("@/lib/service/accounts");
    await ensureAdmin().catch(() => undefined);
  }
}
