import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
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
    <Dialog low title={t("fp.offer_title")} onClose={later}>
      <p className="fp-icon" aria-hidden="true"><Icon name="fingerprint" size={44} /></p>
      <p>{t("fp.offer_body")}</p>
      {failed && <p role="alert" className="error-text">{t("fp.enable_failed")}</p>}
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

  const gate = { print, busy, changed: reason === "changed", onTouch: () => void attempt(), onPassword: () => void app.leaveFingerprint() };
  if (voiceHome) return <VoiceGate gate={gate} name={name} reason={reason} />;
  return <Gate {...gate} plain title={name ? t("fp.welcome", { name: name.split(" ")[0] }) : t("fp.locked")} words={reason ? t(`fp.${reason}`) : t("fp.touch")} label={t("fp.unlock")} password={t("fp.use_password")} />;
}

interface GateProps {
  print: React.RefObject<HTMLButtonElement | null>;
  busy: boolean;
  /** The fingerprints of the phone changed: only the password opens the app now. */
  changed: boolean;
  onTouch: () => void;
  onPassword: () => void;
}

/** The lock screen: who it is for, one big circle, and the password as the way out. `plain` follows the app's text size. */
function Gate({ print, busy, changed, onTouch, onPassword, title, words, label, password, plain, children }: GateProps & { title: string; words: string; label: string; password: string; plain?: boolean; children?: ReactNode }) {
  useEffect(() => {
    darkInFront(true);
    return () => darkInFront(false);
  }, []);
  return (
    <div className={`v-gate${plain ? " plain" : ""}`} lang={plain ? undefined : "en"}>
      <div className="v-gate-who">
        <BrandMark size={64} />
        <h2>{title}</h2>
        <p role={plain ? "status" : undefined}>{words}</p>
      </div>
      <button ref={print} type="button" className="v-print" aria-label={label} disabled={busy || changed} onClick={onTouch}>
        <svg viewBox="0 0 120 120" aria-hidden="true"><circle cx="60" cy="60" r="55" /></svg>
        <Icon name="fingerprint" size={96} />
      </button>
      <div className="v-gate-foot"><button type="button" onClick={onPassword}>{password}</button></div>
      {children}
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
function VoiceGate({ gate, name, reason }: { gate: GateProps; name: string; reason: string }) {
  const { busy } = gate;
  const [heard, setHeard] = useState("");
  const voice = useRef<AppVoice | null>(null);
  useEffect(() => {
    voice.current = new AppVoice(setHeard);
    return () => voice.current?.hush();
  }, []);
  useEffect(() => {
    const words = reason ? GATE_TROUBLE[reason] : busy ? "Touch the fingerprint sensor to open eLearn." : "";
    if (!words) return;
    if (reason) SOUND.edge();
    const timer = window.setTimeout(() => voice.current?.say(words), 500);
    return () => window.clearTimeout(timer);
  }, [reason, busy]);
  return (
    <Gate {...gate} title={`Welcome back${name ? `, ${name.split(" ")[0]}` : ""}`} words={reason ? GATE_TROUBLE[reason] : "Touch the fingerprint sensor"} label="Fingerprint. Tap to try again" password="Use my password">
      <p className="sr-only" role="status" aria-live="assertive">{heard}</p>
    </Gate>
  );
}
