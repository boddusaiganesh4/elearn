/**
 * The Android status and navigation bars sit over the app. Their icons must contrast with the page, which follows the
 * phone's light or dark setting.
 */
import { Capacitor, SystemBars, SystemBarsStyle } from "@capacitor/core";

export function followSystemBars(): () => void {
  if (!Capacitor.isNativePlatform()) return () => undefined;
  const dark = window.matchMedia("(prefers-color-scheme: dark)");
  // "Dark" means a dark background, so light icons.
  const apply = () => void SystemBars.setStyle({ style: dark.matches ? SystemBarsStyle.Dark : SystemBarsStyle.Light }).catch(() => undefined);
  apply();
  dark.addEventListener("change", apply);
  return () => dark.removeEventListener("change", apply);
}
