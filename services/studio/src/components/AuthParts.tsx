"use client";

import { useEffect, useState } from "react";
import { type Key } from "@/i18n";
import { Icon } from "@/components/icons";
import { Modal } from "@/components/ui";
import { get } from "@/lib/web/api";
import { useT } from "@/lib/web/locale";
import { passwordStrength } from "@/lib/web/strength";

export type Provider = "google" | "microsoft";
export const PROVIDER_NAMES: Record<Provider, string> = { google: "Google", microsoft: "Microsoft" };
export type AuthConfig = { production: boolean; passwordMinLength: number; selfSignup: boolean; providers: Record<Provider, boolean> };

export function useAuthConfig(): AuthConfig | null {
  const [config, setConfig] = useState<AuthConfig | null>(null);
  useEffect(() => { get<AuthConfig>("/v1/auth/config").then(setConfig).catch(() => undefined); }, []);
  return config;
}

/** The providers' own marks, as their sign-in branding asks. */
export function ProviderMark({ provider }: { provider: Provider }) {
  return provider === "google" ? (
    <svg width="20" height="20" viewBox="0 0 48 48" aria-hidden="true" focusable="false">
      <path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z" />
      <path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z" />
      <path fill="#FBBC05" d="M10.53 28.59A14.5 14.5 0 0 1 9.5 24c0-1.59.28-3.14.76-4.59l-7.98-6.19A23.93 23.93 0 0 0 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z" />
      <path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z" />
    </svg>
  ) : (
    <svg width="20" height="20" viewBox="0 0 21 21" aria-hidden="true" focusable="false">
      <path fill="#f25022" d="M0 0h10v10H0z" /><path fill="#7fba00" d="M11 0h10v10H11z" /><path fill="#00a4ef" d="M0 11h10v10H0z" /><path fill="#ffb900" d="M11 11h10v10H11z" />
    </svg>
  );
}

/** "Continue with Google / Microsoft". A provider the server has no keys for says so instead of leaving the page. */
export function SocialButtons({ config, label }: { config: AuthConfig | null; label: "signInWith" | "signUpWith" }) {
  const t = useT();
  const [off, setOff] = useState<Provider | null>(null);
  return (
    <div className="social">
      {(["google", "microsoft"] as const).map((p) => {
        const inside = <><ProviderMark provider={p} /> {t(label, { name: PROVIDER_NAMES[p] })}</>;
        // A full page load, not a client-side route: the server answers with a redirect to the provider.
        return config?.providers[p]
          ? <a key={p} className="btn social-btn" href={`/v1/auth/oauth/${p}/start`}>{inside}</a>
          : <button key={p} type="button" className="social-btn" disabled={!config} onClick={() => setOff(p)}>{inside}</button>;
      })}
      {off && (
        <p className="notice social-off" role="alert">
          {t("providerOff", { name: PROVIDER_NAMES[off] })}
          {config && !config.production && <small>{t("providerOffHelp")}</small>}
        </p>
      )}
    </div>
  );
}

const STRENGTH: Key[] = ["strengthShort", "strengthWeak", "strengthFair", "strengthGood", "strengthStrong"];

export function StrengthMeter({ password, min, email, id }: { password: string; min: number; email: string; id: string }) {
  const t = useT();
  const score = passwordStrength(password, min, email);
  return (
    <div className={`strength s${score}`} id={id}>
      <span className="strength-bars" aria-hidden="true">{[1, 2, 3, 4, 5].map((n) => <i key={n} className={password && n <= score + 1 ? "on" : ""} />)}</span>
      <small aria-live="polite">{password ? t(STRENGTH[score], { n: min }) : t("passwordHint", { n: min })}</small>
    </div>
  );
}

/** Terms and privacy open over the form, so nothing typed is lost. */
export function LegalDialog({ which, onClose }: { which: "terms" | "privacy"; onClose: () => void }) {
  const t = useT();
  const lines: Key[] = which === "terms" ? ["terms1", "terms2", "terms3", "terms4"] : ["privacy1", "privacy2", "privacy3", "privacy4", "privacy5"];
  return (
    <Modal open title={t(which === "terms" ? "termsLink" : "privacyLink")} onClose={onClose} footer={<button type="button" className="primary" onClick={onClose}>{t("done")}</button>}>
      <p className="muted">{t("legalDraft")}</p>
      <ul className="legal-list">{lines.map((k) => <li key={k}>{t(k)}</li>)}</ul>
    </Modal>
  );
}

export function Divider({ text }: { text: string }) {
  return <p className="auth-or"><span>{text}</span></p>;
}

export function PasswordInput({ id, value, onChange, autoComplete, describedBy, invalid }: {
  id: string; value: string; onChange: (v: string) => void; autoComplete: "current-password" | "new-password"; describedBy?: string; invalid?: boolean;
}) {
  const t = useT();
  const [show, setShow] = useState(false);
  return (
    <span className="input-icon">
      <Icon name="lock" size={18} />
      <input id={id} type={show ? "text" : "password"} autoComplete={autoComplete} required value={value} aria-describedby={describedBy} aria-invalid={invalid || undefined} onChange={(e) => onChange(e.target.value)} />
      <button type="button" className="icon-btn" aria-pressed={show} aria-label={t("showPassword")} title={t("showPassword")} onClick={() => setShow(!show)}>
        <Icon name={show ? "eyeOff" : "eye"} size={18} />
      </button>
    </span>
  );
}
