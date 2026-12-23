function num(value: string | undefined, fallback: number): number {
  const n = Number(value);
  return Number.isFinite(n) && n > 0 ? n : fallback;
}

/** Read lazily so tests can change process.env between cases. */
export function env() {
  return {
    registryUrl: (process.env.REGISTRY_URL ?? "http://localhost:8103").replace(/\/$/, ""),
    registryAdminToken: process.env.REGISTRY_ADMIN_TOKEN ?? "dev-registry-admin",
    /** Signs the download tokens for restricted chapters; the registry holds the same value. */
    downloadTokenSecret: process.env.DOWNLOAD_TOKEN_SECRET ?? "dev-download-secret",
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
    /** Sample text may only be approved where the AI is the test one (development and automated tests). */
    allowSampleText: process.env.LLM_PROVIDER === "fake" || process.env.ALLOW_SAMPLE_TEXT === "1",
    /** "production" refuses the built-in local admin password and needs real mail settings for reset links. */
    production: process.env.STUDIO_MODE === "production",
    /** Where the studio is served (for links in emails and the Secure cookie flag). */
    origin: (process.env.STUDIO_ORIGIN ?? "http://localhost:8102").replace(/\/$/, ""),
    /** Where the learner app is served (for students' password-reset links). */
    learnerOrigin: (process.env.LEARNER_ORIGIN ?? process.env.NEXT_PUBLIC_LEARNER_ORIGIN ?? "http://localhost:5105").replace(/\/$/, ""),
    /** Studio (browser) sessions. */
    sessionHours: num(process.env.STUDIO_SESSION_HOURS, 12),
    /** Learner-app sessions last longer so students can keep using downloaded chapters offline. */
    appSessionDays: num(process.env.APP_SESSION_DAYS, 30),
    /** The first admin, created at start-up when there is no active admin yet. */
    adminEmail: (process.env.ADMIN_EMAIL ?? "").trim().toLowerCase(),
    adminPassword: process.env.ADMIN_PASSWORD ?? "",
    /** NIST SP 800-63B: at least 8 characters (15 when a password is the only factor), no composition rules. */
    passwordMin: Math.max(8, Math.floor(num(process.env.PASSWORD_MIN_LENGTH, 8))),
    resetMinutes: num(process.env.PASSWORD_RESET_MINUTES, 30),
    /** Outgoing mail (password resets), e.g. Gmail: smtp.gmail.com, port 465, an App Password. */
    smtp: {
      host: process.env.SMTP_HOST ?? "",
      port: num(process.env.SMTP_PORT, 465),
      user: process.env.SMTP_USER ?? "",
      pass: (process.env.SMTP_PASS ?? "").replace(/\s+/g, ""),
      from: process.env.MAIL_FROM ?? process.env.SMTP_USER ?? "",
    },
    /** Teachers and reviewers may create their own account; the school admin then verifies them. "off" turns it off. */
    selfSignup: (process.env.SELF_SIGNUP ?? "on") !== "off",
    /** "Continue with Google / Microsoft": each is offered once its client id and secret are set (see .env.example). */
    google: { clientId: process.env.GOOGLE_CLIENT_ID ?? "", clientSecret: process.env.GOOGLE_CLIENT_SECRET ?? "" },
    microsoft: { clientId: process.env.MICROSOFT_CLIENT_ID ?? "", clientSecret: process.env.MICROSOFT_CLIENT_SECRET ?? "", tenant: process.env.MICROSOFT_TENANT || "common" },
    dataDir: process.env.DATA_DIR ?? "./data/studio",
  };
}
