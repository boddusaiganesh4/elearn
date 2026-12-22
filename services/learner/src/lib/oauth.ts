import { App } from "@capacitor/app";
import { Browser } from "@capacitor/browser";
import { oauthStartUrl, type Provider } from "../api/account";
import { isNativeApp } from "./biometric";

/**
 * "Continue with Google / Microsoft". The studio does the sign-in with the provider and sends the browser back with a
 * one-time code (never the session itself); the app swaps the code for its session.
 *   Android app: a browser tab opens; the studio sends it back to app.elearn.learner://oauth, which opens the app.
 *   Web: the page itself goes to the provider and comes back to #/oauth.
 */
export const APP_RETURN = "app.elearn.learner://oauth";

export type OAuthAnswer = { ok: true; code: string } | { ok: false; error: string };

const CODE = /^[A-Za-z0-9_-]{20,200}$/;

/** The studio's answer from the part after ? (of the app address, or of the web page's #/oauth). */
export function parseAnswer(query: string): OAuthAnswer {
  const q = new URLSearchParams(query.replace(/^\?/, ""));
  const code = q.get("code") ?? "";
  if (CODE.test(code)) return { ok: true, code };
  return { ok: false, error: q.get("error") && /^[a-z_]{1,30}$/.test(q.get("error")!) ? q.get("error")! : "failed" };
}

const webReturn = () => `${window.location.origin}${window.location.pathname}#/oauth`;

/** Starts the sign-in. On the web the page is left and "left" comes back; on Android it waits for the answer. */
export async function startProviderSignIn(provider: Provider): Promise<OAuthAnswer | "left"> {
  if (!isNativeApp()) {
    window.location.assign(oauthStartUrl(provider, webReturn()));
    return "left";
  }
  return new Promise<OAuthAnswer>((resolve) => {
    const handles: { remove: () => Promise<void> }[] = [];
    let done = false;
    const finish = (answer: OAuthAnswer) => {
      if (done) return;
      done = true;
      for (const h of handles) void h.remove();
      void Browser.close().catch(() => undefined);
      resolve(answer);
    };
    void (async () => {
      handles.push(
        await App.addListener("appUrlOpen", ({ url }) => {
          if (!url.startsWith(APP_RETURN)) return;
          finish(parseAnswer(url.includes("?") ? url.slice(url.indexOf("?")) : ""));
        }),
      );
      // The tab was closed by hand. Android also reports this just before the app opens from the return address, so wait a moment for that.
      handles.push(await Browser.addListener("browserFinished", () => void window.setTimeout(() => finish({ ok: false, error: "cancelled" }), 1500)));
      try {
        await Browser.open({ url: oauthStartUrl(provider, APP_RETURN) });
      } catch {
        finish({ ok: false, error: "failed" });
      }
    })();
  });
}
