/**
 * The Android status and navigation bars sit over the app. Their icons must contrast with the page, which follows the
 * phone's light or dark setting.
 */
import { Capacitor, SystemBars, SystemBarsStyle } from "@capacitor/core";

const dark = typeof window !== "undefined" ? window.matchMedia?.("(prefers-color-scheme: dark)") : undefined;
let inFront = false;
// "Dark" means a dark background, so light icons.
const apply = () => void SystemBars.setStyle({ style: inFront || dark?.matches ? SystemBarsStyle.Dark : SystemBarsStyle.Light }).catch(() => undefined);

export function followSystemBars(): () => void {
  if (!Capacitor.isNativePlatform()) return () => undefined;
  apply();
  dark?.addEventListener("change", apply);
  return () => dark?.removeEventListener("change", apply);
}

/** A dark screen (the voice screens, the fingerprint of Voice home) is in front of the page, whatever the phone's setting. */
export function darkInFront(on: boolean): void {
  inFront = on;
  if (Capacitor.isNativePlatform()) apply();
}
