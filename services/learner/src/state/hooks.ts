import { liveQuery } from "dexie";
import { MEDIA, sizeClassFor, type SizeClass } from "@design/size-classes";
import { useCallback, useEffect, useState } from "react";
import { knownSilent } from "../lib/tts";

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

/** Whether it is certain nothing can be read aloud. Asked again when the browser has finished listing its voices. */
export function useKnownSilent(lang: string): boolean {
  const [silent, setSilent] = useState(() => knownSilent(lang));
  useEffect(() => {
    const check = () => setSilent(knownSilent(lang));
    check();
    if (typeof speechSynthesis === "undefined") return;
    speechSynthesis.addEventListener?.("voiceschanged", check);
    return () => speechSynthesis.removeEventListener?.("voiceschanged", check);
  }, [lang]);
  return silent;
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

export { go, navigate, back, useRoute, parseHash, chapterPath, type Route } from "./router";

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

/** True while a CSS media query matches; updates when the window crosses it (a phone turned sideways, a foldable opened). */
export function useMediaQuery(query: string): boolean {
  const get = () => typeof window !== "undefined" && !!window.matchMedia?.(query).matches;
  const [matches, setMatches] = useState(get);
  useEffect(() => {
    const m = window.matchMedia?.(query);
    if (!m) return;
    const on = () => setMatches(m.matches);
    on();
    m.addEventListener("change", on);
    return () => m.removeEventListener("change", on);
  }, [query]);
  return matches;
}

/** Current window size class (plan 3b.1), via matchMedia so it updates only when a boundary is crossed. */
export function useSizeClass(): SizeClass {
  const get = () => (typeof window === "undefined" ? "expanded" : sizeClassFor(window.innerWidth));
  const [size, setSize] = useState<SizeClass>(get);
  useEffect(() => {
    const lists = Object.values(MEDIA).map((q) => window.matchMedia?.(q)).filter(Boolean) as MediaQueryList[];
    const on = () => setSize(get());
    lists.forEach((m) => m.addEventListener("change", on));
    return () => lists.forEach((m) => m.removeEventListener("change", on));
  }, []);
  return size;
}
