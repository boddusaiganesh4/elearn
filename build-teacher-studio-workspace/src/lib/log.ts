/**
 * JSON-lines logger. Callers pass only ids and counts: never question text,
 * learner ids next to text, tokens or API keys.
 */
export function log(level: "info" | "warn" | "error", msg: string, requestId?: string, extra?: Record<string, unknown>) {
  const line = { ts: new Date().toISOString(), level, service: "studio-api", requestId: requestId ?? "-", msg, ...extra };
  process.stdout.write(JSON.stringify(line) + "\n");
}
