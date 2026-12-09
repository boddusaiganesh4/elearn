import { liveQuery } from "dexie";
import { useCallback, useEffect, useState } from "react";

/** Subscribe to a Dexie query; re-runs whenever the tables it read change. */
export function useLive<T>(querier: () => Promise<T> | T, deps: unknown[], initial: T): T {
  const [value, setValue] = useState<T>(initial);
  useEffect(() => {
    const sub = liveQuery(querier).subscribe({ next: setValue, error: () => undefined });
    return () => sub.unsubscribe();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);
  return value;
}

export function useOnline(): boolean {
  const [online, setOnline] = useState(typeof navigator === "undefined" ? true : navigator.onLine);
  useEffect(() => {
    const on = () => setOnline(true);
    const off = () => setOnline(false);
    window.addEventListener("online", on);
    window.addEventListener("offline", off);
    return () => {
      window.removeEventListener("online", on);
      window.removeEventListener("offline", off);
    };
  }, []);
  return online;
}

export interface Route {
  name: "home" | "join" | "chapter" | "settings" | "privacy";
  chapterId?: string;
  code?: string;
  view?: string;
}

export function parseHash(hash: string): Route {
  const [path, query = ""] = hash.replace(/^#/, "").split("?");
  const parts = path.split("/").filter(Boolean);
  if (parts[0] === "join") return { name: "join", code: new URLSearchParams(query).get("code") ?? undefined };
  if (parts[0] === "chapter" && parts[1]) return { name: "chapter", chapterId: parts[1], view: new URLSearchParams(query).get("view") ?? undefined };
  if (parts[0] === "settings") return { name: "settings" };
  if (parts[0] === "privacy") return { name: "privacy" };
  return { name: "home" };
}

export function useRoute(): Route {
  const read = () => {
    const route = parseHash(window.location.hash);
    if (route.name === "home" && window.location.pathname.endsWith("/join")) {
      return { name: "join", code: new URLSearchParams(window.location.search).get("code") ?? undefined } as Route;
    }
    return route;
  };
  const [route, setRoute] = useState<Route>(read);
  useEffect(() => {
    const on = () => setRoute(read());
    window.addEventListener("hashchange", on);
    return () => window.removeEventListener("hashchange", on);
  }, []);
  return route;
}

export const go = (hash: string): void => {
  window.location.hash = hash;
};

export function useReducedMotion(): boolean {
  const query = "(prefers-reduced-motion: reduce)";
  const get = useCallback(() => typeof window !== "undefined" && !!window.matchMedia?.(query).matches, []);
  const [reduced, setReduced] = useState(get);
  useEffect(() => {
    const m = window.matchMedia?.(query);
    if (!m) return;
    const on = () => setReduced(m.matches);
    m.addEventListener("change", on);
    return () => m.removeEventListener("change", on);
  }, []);
  return reduced;
}
