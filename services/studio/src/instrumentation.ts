export async function register() {
  if (process.env.NEXT_RUNTIME === "nodejs") {
    const { startScheduler } = await import("@/lib/scheduler");
    startScheduler();
    // Production mode with no accounts: write the one-time first-admin invite to a file in DATA_DIR.
    const { ensureFirstAdminInvite } = await import("@/lib/service/accounts");
    await ensureFirstAdminInvite().catch(() => undefined);
  }
}
