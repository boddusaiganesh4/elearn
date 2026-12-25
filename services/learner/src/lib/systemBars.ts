/**
 * The Android status and navigation bars sit over the app. Their icons must contrast with the page, light or dark.
 */
import { Capacitor, SystemBars, SystemBarsStyle } from "@capacitor/core";
import { isDark, onTheme } from "./theme";

let inFront = false;
let scene = false;
// "Dark" means a dark background, so light icons.
const apply = () => void SystemBars.setStyle({ style: inFront || scene || isDark() ? SystemBarsStyle.Dark : SystemBarsStyle.Light }).catch(() => undefined);

export function followSystemBars(): () => void {
  if (!Capacitor.isNativePlatform()) return () => undefined;
  apply();
  return onTheme(apply);
}

/** A scene is under the status bar: its colours are deep in both themes. */
export function overScene(on: boolean): void {
  if (scene === on) return;
  scene = on;
  if (Capacitor.isNativePlatform()) apply();
}

/** A dark screen (the voice screens, the fingerprint of Voice home) is in front of the page, whatever the phone's setting. */
export function darkInFront(on: boolean): void {
  inFront = on;
  if (Capacitor.isNativePlatform()) apply();
}
