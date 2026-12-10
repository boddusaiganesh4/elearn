function num(value: string | undefined, fallback: number): number {
  const n = Number(value);
  return Number.isFinite(n) && n > 0 ? n : fallback;
}

/** Read lazily so tests can change process.env between cases. */
export function env() {
  return {
    studioToken: process.env.STUDIO_TOKEN ?? "dev-studio-token",
    registryUrl: (process.env.REGISTRY_URL ?? "http://localhost:8103").replace(/\/$/, ""),
    registryAdminToken: process.env.REGISTRY_ADMIN_TOKEN ?? "dev-registry-admin",
    pipelineUrl: (process.env.PIPELINE_URL ?? "http://localhost:8101").replace(/\/$/, ""),
    maxUploadMb: num(process.env.MAX_UPLOAD_MB, 50),
    corsOrigins: (process.env.CORS_ORIGINS ?? "http://localhost:5102,http://localhost:5105")
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean),
    pollIntervalMs: num(process.env.POLL_INTERVAL_MS, 2000),
    eventsRatePerMin: num(process.env.EVENTS_RATE_PER_MIN, 120),
    /** Insights privacy floor (plan 5.3): a count from fewer distinct learners than this is never shown. */
    insightsMinGroup: Math.max(1, Math.floor(num(process.env.INSIGHTS_MIN_GROUP, 5))),
    /** Learner events (and their replies) are deleted after this many days. */
    eventsRetentionDays: Math.max(1, Math.floor(num(process.env.EVENTS_RETENTION_DAYS, 180))),
    /** "production" turns the shared STUDIO_TOKEN off: everyone signs in with their own account (plan 6.2). */
    production: process.env.STUDIO_MODE === "production",
    /** Where the studio is served, for passkeys: the origin the browser shows, and the domain (RP ID) passkeys are bound to. */
    origin: (process.env.STUDIO_ORIGIN ?? "http://localhost:8102").replace(/\/$/, ""),
    rpId: process.env.STUDIO_RP_ID ?? new URL(process.env.STUDIO_ORIGIN ?? "http://localhost:8102").hostname,
    rpName: process.env.STUDIO_RP_NAME ?? "eLearn Studio",
    sessionHours: num(process.env.STUDIO_SESSION_HOURS, 12),
    dataDir: process.env.DATA_DIR ?? "./data/studio",
  };
}
