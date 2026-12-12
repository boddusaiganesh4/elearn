import { env } from "@/lib/env";

export type ServiceStatus = { pipeline: "ok" | "down"; registry: "ok" | "down" };

const TTL_MS = 15_000;
let cached: { at: number; value: Promise<ServiceStatus> } | null = null;

const ping = (base: string): Promise<"ok" | "down"> =>
  fetch(`${base}/v1/health`, { signal: AbortSignal.timeout(2000), cache: "no-store" }).then((r) => (r.ok ? "ok" : "down"), () => "down");

/** Public, so the answer is cached: a busy sign-in page must not become traffic to the services behind it. */
export function serviceStatus(): Promise<ServiceStatus> {
  if (!cached || Date.now() - cached.at > TTL_MS) {
    cached = { at: Date.now(), value: Promise.all([ping(env().pipelineUrl), ping(env().registryUrl)]).then(([pipeline, registry]) => ({ pipeline, registry })) };
  }
  return cached.value;
}
