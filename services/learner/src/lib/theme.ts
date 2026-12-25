/**
 * Light or dark: the student's choice, or the phone's setting. The page carries it as `data-theme` on <html>, which
 * styles/look.css follows. A small copy is kept in localStorage, because index.html needs it before the first drawing and
 * the profile in IndexedDB comes too late for that.
 */
export type Theme = "phone" | "light" | "dark";
export const THEMES: readonly Theme[] = ["phone", "light", "dark"];

const KEY = "theme";
const BAR = { light: "#f1f4fc", dark: "#070d20" };
const phone = typeof window !== "undefined" ? window.matchMedia?.("(prefers-color-scheme: dark)") : undefined;
const watchers = new Set<() => void>();
let chosen: Theme = "phone";

export const isDark = (): boolean => (chosen === "phone" ? !!phone?.matches : chosen === "dark");

function show(): void {
  const now = isDark() ? "dark" : "light";
  document.documentElement.dataset.theme = now;
  document.querySelector('meta[name="theme-color"]')?.setAttribute("content", BAR[now]);
  watchers.forEach((f) => f());
}

export function applyTheme(theme: Theme = "phone"): void {
  chosen = theme;
  try {
    if (theme === "phone") localStorage.removeItem(KEY);
    else localStorage.setItem(KEY, theme);
  } catch {
    // Without localStorage the choice still holds; the app only starts in the phone's colours for a moment.
  }
  show();
}

/** Calls back when the page turns light or dark. */
export function onTheme(f: () => void): () => void {
  watchers.add(f);
  return () => watchers.delete(f);
}

phone?.addEventListener?.("change", show);
