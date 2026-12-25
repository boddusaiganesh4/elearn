import { App } from "@capacitor/app";
import { isNativeApp } from "./biometric";
import { voiceBack } from "../voice/back";
import { navigate, parseHash } from "../state/router";

/**
 * The Android Back button (and the back gesture). Capacitor 8 leaves it to the app, and without this it closes the app.
 *   0. The voice screens are in front of everything else and go back one step of their own.
 *   1. An open dialog closes first.
 *   2. The lock screen and the first screen (Home) send the app to the background, like most Android apps.
 *   3. Progress and the Settings list are top-level tabs: Back goes to Home.
 *   4. Anything deeper (a chapter, a Settings page, the review) goes back one step in the app's own history.
 * Does nothing in a browser, where the browser's Back button already works.
 */
export function installBackButton(isLocked: () => boolean): () => void {
  if (!isNativeApp()) return () => undefined;
  const listener = App.addListener("backButton", () => {
    if (voiceBack()) return;
    // The last one is on top: a panel over the page viewer is closed before the viewer.
    const dialog = [...document.querySelectorAll<HTMLElement>('[role="dialog"]')].pop();
    if (dialog) {
      dialog.querySelector<HTMLElement>(".dialog-close, [data-back-close]")?.click();
      return;
    }
    const bar = [...document.querySelectorAll<HTMLElement>(".actionbar-close")].find((el) => el.getClientRects().length > 0);
    if (bar) {
      bar.click();
      return;
    }
    if (isLocked()) {
      void App.minimizeApp();
      return;
    }
    const route = parseHash(window.location.hash);
    if (route.name === "home" || route.name === "login") {
      void App.minimizeApp();
      return;
    }
    const topLevel = route.name === "progress" || (route.name === "settings" && !route.section);
    const depth = typeof history.state?.alp === "number" ? (history.state.alp as number) : 0;
    if (topLevel || depth <= 0) navigate("/", { replace: true });
    else history.back();
  });
  return () => void listener.then((l) => l.remove());
}
