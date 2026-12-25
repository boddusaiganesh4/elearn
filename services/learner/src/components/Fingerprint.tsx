import { useCallback, useEffect, useRef, useState } from "react";
import brand from "@brand";
import { biometricState, isNativeApp } from "../lib/biometric";
import { t } from "../i18n";
import { useApp } from "../state/app";
import { BrandMark, Icon } from "./Icon";
import { Dialog } from "./Dialog";
import { darkInFront } from "../lib/systemBars";
import { SOUND } from "../voice/sounds";
import { AppVoice } from "../voice/speak";
import { keepSensor } from "../voice/VoiceBubble";

/** True when the Android app should offer to turn on fingerprint sign-in (signed in, phone has a fingerprint, not asked before). */
export function useFingerprintOffer(): boolean {
  const app = useApp();
  const account = app.profile.account;
  const eligible =
    isNativeApp() && !!account && !account.mustChangePassword && !app.profile.sessionExpired && !app.profile.fingerprint && !app.profile.fingerprintDeclined && !app.locked;
  const [ready, setReady] = useState(false);
  useEffect(() => {
    if (!eligible) {
      setReady(false);
      return;
    }
    let live = true;
    void biometricState().then((s) => live && setReady(s === "ready"));
    return () => {
      live = false;
    };
  }, [eligible]);
  return eligible && ready;
}

/** Asked once after the first password sign-in, like a banking app. */
export function FingerprintOffer() {
  const app = useApp();
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const later = () => void app.patchProfile({ fingerprintDeclined: true });
  return (
    <Dialog title={t("fp.offer_title")} onClose={later}>
      <p className="fp-offer-icon" aria-hidden="true"><Icon name="fingerprint" size={40} /></p>
      <p>{t("fp.offer_body")}</p>
      {failed && <p role="alert" className="error-text">{t("fp.enable_failed")}</p>}
      <div className="dialog-actions">
        <button
          type="button"
          className="btn"
          disabled={busy}
          onClick={() => {
            setBusy(true);
            setFailed(false);
            void app.enableFingerprint().then((ok) => {
              setBusy(false);
              setFailed(!ok);
            });
          }}
        >
          {t("fp.offer_yes")}
        </button>
        <button type="button" className="btn ghost" disabled={busy} onClick={later}>{t("fp.offer_no")}</button>
      </div>
    </Dialog>
  );
}

/** In front of everything while the app is locked: the phone's fingerprint prompt opens by itself; email and password is the way out. */
export function Unlock() {
  const app = useApp();
  const [reason, setReason] = useState<"" | "cancelled" | "locked_out" | "changed" | "failed">("");
  const [busy, setBusy] = useState(false);
  const started = useRef(false);
  const name = app.profile.account?.name ?? "";
  const voiceHome = app.profile.account?.home === "voice";
  const print = useRef<HTMLButtonElement>(null);

  const attempt = useCallback(async () => {
    setBusy(true);
    setReason("");
    // Measured before: on success the lock screen is already gone, and the big bubble grows out of the sensor's circle.
    keepSensor(print.current?.getBoundingClientRect());
    const r = await app.unlock();
    if (!r.ok) {
      setBusy(false);
      setReason(r.reason);
    }
  }, [app]);

  useEffect(() => {
    if (started.current) return;
    started.current = true;
    void attempt();
  }, [attempt]);

  if (voiceHome) return <VoiceGate name={name} reason={reason} busy={busy} print={print} onTouch={() => void attempt()} onPassword={() => void app.leaveFingerprint()} />;
  return (
    <div className="join auth pad">
      <div className="auth-hero">
        <span className="auth-logo" aria-hidden="true"><BrandMark /></span>
        <h1>{brand.name}</h1>
        <p className="muted">{name ? t("fp.welcome", { name }) : t("fp.locked")}</p>
      </div>
      <div className="card fp-card">
        {reason && <p role="alert" className="error-text">{t(`fp.${reason}`)}</p>}
        {reason !== "changed" && (
          <button type="button" className="btn fp-button" disabled={busy} onClick={() => void attempt()}>
            <Icon name="fingerprint" size={24} /> {busy ? t("common.loading") : t("fp.unlock")}
          </button>
        )}
        <button type="button" className="link-btn" onClick={() => void app.leaveFingerprint()}>{t("fp.use_password")}</button>
      </div>
    </div>
  );
}

const GATE_TROUBLE: Record<string, string> = {
  cancelled: "Tap the middle of the screen, and touch the fingerprint sensor again.",
  locked_out: "Too many tries. Wait a little, then tap the middle of the screen.",
  changed: "The fingerprints on this phone have changed. Sign in with your password. The button is at the bottom.",
  failed: "That did not work. Tap the middle of the screen, and touch the fingerprint sensor again.",
};

/** The lock screen of a student with Voice home: one big circle, and everything is also said aloud, in English. */
function VoiceGate({ name, reason, busy, print, onTouch, onPassword }: { name: string; reason: string; busy: boolean; print: React.RefObject<HTMLButtonElement | null>; onTouch: () => void; onPassword: () => void }) {
  const [heard, setHeard] = useState("");
  const voice = useRef<AppVoice | null>(null);
  useEffect(() => {
    voice.current = new AppVoice(setHeard);
    darkInFront(true);
    return () => {
      voice.current?.hush();
      darkInFront(false);
    };
  }, []);
  useEffect(() => {
    const words = reason ? GATE_TROUBLE[reason] : busy ? "Touch the fingerprint sensor to open eLearn." : "";
    if (!words) return;
    if (reason) SOUND.edge();
    const timer = window.setTimeout(() => voice.current?.say(words), 500);
    return () => window.clearTimeout(timer);
  }, [reason, busy]);
  return (
    <div className="v-gate" lang="en">
      <div className="v-gate-who">
        <BrandMark size={64} />
        <h2>Welcome back{name ? `, ${name.split(" ")[0]}` : ""}</h2>
        <p>{reason ? GATE_TROUBLE[reason] : "Touch the fingerprint sensor"}</p>
      </div>
      <button ref={print} type="button" className="v-print" aria-label="Fingerprint. Tap to try again" disabled={busy || reason === "changed"} onClick={onTouch}>
        <svg viewBox="0 0 120 120" aria-hidden="true"><circle cx="60" cy="60" r="55" /></svg>
        <Icon name="fingerprint" size={96} />
      </button>
      <div className="v-gate-foot"><button type="button" onClick={onPassword}>Use my password</button></div>
      <p className="sr-only" role="status" aria-live="assertive">{heard}</p>
    </div>
  );
}
