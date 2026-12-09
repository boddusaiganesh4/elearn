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
  };
}
