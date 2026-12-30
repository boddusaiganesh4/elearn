"use client";

import { useEffect, useSyncExternalStore } from "react";

/**
 * What the person has chosen about the signed-in frame: the side bar folded or not, light or dark, and calm movement.
 * Kept in the browser only. The welcome and sign-in pages do not use any of it.
 */
type Prefs = { sidebar: "mini" | "full" | ""; theme: "light" | "dark" | ""; motion: "calm" | "" };

const KEYS: Record<keyof Prefs, string> = { sidebar: "studio.sidebar", theme: "studio.theme", motion: "studio.motion" };
const CHANGED = "studio-prefs";

const read = (k: keyof Prefs): string => {
  try { return window.localStorage.getItem(KEYS[k]) ?? ""; } catch { return ""; }
};

export function setPref<K extends keyof Prefs>(k: K, v: Prefs[K]): void {
  try {
    if (v) window.localStorage.setItem(KEYS[k], v);
    else window.localStorage.removeItem(KEYS[k]);
  } catch { /* storage may be turned off: the choice then lasts until the page is left */ }
  window.dispatchEvent(new Event(CHANGED));
}

const subscribe = (done: () => void) => {
  window.addEventListener(CHANGED, done);
  window.addEventListener("storage", done);
  return () => {
    window.removeEventListener(CHANGED, done);
    window.removeEventListener("storage", done);
  };
};

export function usePref<K extends keyof Prefs>(k: K): Prefs[K] {
  return useSyncExternalStore(subscribe, () => read(k) as Prefs[K], () => "" as Prefs[K]);
}

export function useMedia(query: string): boolean {
  return useSyncExternalStore(
    (done) => {
      const m = window.matchMedia(query);
      m.addEventListener("change", done);
      return () => m.removeEventListener("change", done);
    },
    () => window.matchMedia(query).matches,
    () => false,
  );
}

/** Puts the chosen colours and movement on the page while the signed-in frame is showing, and takes them off again after. */
export function useLook(on: boolean): void {
  const theme = usePref("theme");
  const motion = usePref("motion");
  useEffect(() => {
    if (!on) return;
    const root = document.documentElement;
    if (theme) root.dataset.theme = theme;
    if (motion) root.dataset.motion = motion;
    return () => {
      delete root.dataset.theme;
      delete root.dataset.motion;
    };
  }, [on, theme, motion]);
}
