import { useCallback, useEffect, useRef, useState } from "react";
import brand from "@brand";
import { biometricState, isNativeApp } from "../lib/biometric";
import { t } from "../i18n";
import { useApp } from "../state/app";
import { BrandMark, Icon } from "./Icon";
import { Dialog } from "./Dialog";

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

  const attempt = useCallback(async () => {
    setBusy(true);
    setReason("");
    const r = await app.unlock();
    // On success the lock screen is already gone.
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
