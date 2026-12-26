import { App } from "@capacitor/app";
import { isNativeApp } from "./biometric";
import { voiceBack } from "../voice/back";
import { goBack, parseHash } from "../state/router";

/**
 * The Android Back button (and the back gesture). Capacitor 8 leaves it to the app, and without this it closes the app.
 *   0. The voice screens are in front of everything else and go back one step of their own.
 *   1. An open dialog closes first.
 *   2. The lock screen and the first screen (Home) send the app to the background, like most Android apps.
 *   3. Everything else goes where the arrow on the screen goes (goBack in state/router.ts).
 * Does nothing in a browser, where the browser's Back button already works.
 */
export function installBackButton(isLocked: () => boolean): () => void {
  if (!isNativeApp()) return () => undefined;
  const listener = App.addListener("backButton", () => {
    if (voiceBack()) return;
    // The last one is on top: a panel over the page viewer is closed before the viewer. The voice screens are not counted:
    // they stay in the page while closed (and voiceBack above answers when they are open).
    const dialog = [...document.querySelectorAll<HTMLElement>('[role="dialog"]:not(.voice)')].pop();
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
    goBack();
  });
  return () => void listener.then((l) => l.remove());
}
