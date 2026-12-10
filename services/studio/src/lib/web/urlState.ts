"use client";

import { useSearchParams } from "next/navigation";
import { useCallback } from "react";

/**
 * A query parameter as UI state (plan 3a): reloads, links and the Back button keep the panel, editor tab and sentence.
 * Values are checked against an allow-list. Switching tabs replaces the history entry; pass { push: true } when the
 * user opens something they would expect Back to undo. Next.js keeps useSearchParams in sync with history.replaceState.
 */
export function useUrlParam<T extends string>(key: string, allowed: readonly T[], fallback: T): [T, (v: T, opts?: { push?: boolean }) => void] {
  const params = useSearchParams();
  const raw = params.get(key);
  const value = raw !== null && (allowed as readonly string[]).includes(raw) ? (raw as T) : fallback;
  const set = useCallback(
    (v: T, opts: { push?: boolean } = {}) => setQuery({ [key]: v === fallback ? null : v }, opts),
    [key, fallback],
  );
  return [value, set];
}

/** Sets or removes several query parameters in one history entry. */
export function setQuery(values: Record<string, string | null | undefined>, opts: { push?: boolean } = {}): void {
  const url = new URL(window.location.href);
  for (const [k, v] of Object.entries(values)) {
    if (v === null || v === undefined || v === "") url.searchParams.delete(k);
    else url.searchParams.set(k, v);
  }
  if (url.href === window.location.href) return;
  if (opts.push) window.history.pushState(null, "", url);
  else window.history.replaceState(null, "", url);
}
