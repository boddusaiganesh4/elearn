// Build-time configuration: only the three VITE_ URLs from the architecture reference.
const env = import.meta.env as Record<string, string | undefined>;

function trimSlash(url: string): string {
  return url.replace(/\/+$/, "");
}

export const REGISTRY_URL = trimSlash(env.VITE_REGISTRY_URL ?? "http://localhost:8103");
export const TUTOR_URL = trimSlash(env.VITE_TUTOR_URL ?? "http://localhost:8104");
export const EVENTS_URL = trimSlash(env.VITE_EVENTS_URL ?? "http://localhost:8102");

export function registryFile(chapterId: string, version: number, path: string): string {
  return `${REGISTRY_URL}/packs/${chapterId}/${version}/${path}`;
}

export function resolveRegistry(url: string): string {
  return /^https?:\/\//.test(url) ? url : `${REGISTRY_URL}${url.startsWith("/") ? "" : "/"}${url}`;
}
