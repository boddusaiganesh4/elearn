"use client";

import { useEffect, useState } from "react";
import { ErrorAlert, Field } from "@/components/common";
import { get } from "@/lib/web/api";
import { useT } from "@/lib/web/locale";

let minLength: Promise<number> | null = null;
/** The server's minimum password length, for the hint text. */
export function usePasswordMin(): number {
  const [n, setN] = useState(8);
  useEffect(() => {
    minLength ??= get<{ passwordMinLength: number }>("/v1/auth/config").then((c) => c.passwordMinLength).catch(() => 8);
    void minLength.then(setN);
  }, []);
  return n;
}

/**
 * New password, typed twice. With `current`, also asks for the current password (changing it while signed in).
 * The browser's password manager can fill and save it (autocomplete="new-password").
 */
export function PasswordForm({ current, username, submitLabel, onSubmit, idPrefix = "pw" }: {
  current?: boolean;
  /** The account's email, so a password manager saves the new password against it. */
  username?: string;
  submitLabel: string;
  onSubmit: (v: { current: string; password: string }) => Promise<void>;
  idPrefix?: string;
}) {
  const t = useT();
  const min = usePasswordMin();
  const [v, setV] = useState({ current: "", password: "", again: "" });
  const [show, setShow] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const [tried, setTried] = useState(false);
  const [busy, setBusy] = useState(false);

  // The button stays enabled: pressing it says what is missing, next to the field.
  const length = [...v.password].length;
  const missingCurrent = tried && current && !v.current;
  const tooShort = tried && length < min;
  const mismatch = tried && v.password !== v.again;

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setTried(true);
    if ((current && !v.current) || length < min || v.password !== v.again) return;
    setBusy(true);
    try {
      await onSubmit({ current: v.current, password: v.password });
      setV({ current: "", password: "", again: "" });
      setTried(false);
    } catch (err) {
      setError(err);
    } finally {
      setBusy(false);
    }
  }

  const type = show ? "text" : "password";
  return (
    <form className="stack" onSubmit={(e) => void submit(e)} noValidate>
      <ErrorAlert error={error} />
      {username && <input className="sr-only" type="email" autoComplete="username" value={username} readOnly tabIndex={-1} aria-hidden="true" />}
      {current && (
        <Field id={`${idPrefix}-c`} label={t("currentPassword")} error={missingCurrent ? t("currentNeeded") : undefined}>
          <input id={`${idPrefix}-c`} type={type} autoComplete="current-password" autoCapitalize="none" spellCheck={false} required aria-invalid={missingCurrent || undefined} aria-describedby={missingCurrent ? `${idPrefix}-c-err` : undefined} value={v.current} onChange={(e) => setV({ ...v, current: e.target.value })} />
        </Field>
      )}
      <Field id={`${idPrefix}-n`} label={t("newPassword")} error={tooShort ? t("passwordShort", { n: min }) : undefined}>
        <input id={`${idPrefix}-n`} type={type} autoComplete="new-password" autoCapitalize="none" spellCheck={false} required aria-invalid={tooShort || undefined} aria-describedby={`${idPrefix}-help${tooShort ? ` ${idPrefix}-n-err` : ""}`} value={v.password} onChange={(e) => setV({ ...v, password: e.target.value })} />
      </Field>
      <p id={`${idPrefix}-help`} className="hint">
        {t("passwordRules", { n: min })}
        {length > 0 && <strong className={length < min ? undefined : "ok-text"}> {length < min ? t("passwordMore", { n: min - length }) : `✓ ${t("passwordLongEnough")}`}</strong>}
      </p>
      <Field id={`${idPrefix}-a`} label={t("confirmPassword")} error={mismatch ? t("passwordsDiffer") : undefined}>
        <input id={`${idPrefix}-a`} type={type} autoComplete="new-password" autoCapitalize="none" spellCheck={false} required aria-invalid={mismatch || undefined} aria-describedby={mismatch ? `${idPrefix}-a-err` : undefined} value={v.again} onChange={(e) => setV({ ...v, again: e.target.value })} />
      </Field>
      <label className="check">
        <input type="checkbox" checked={show} onChange={(e) => setShow(e.target.checked)} /> {t("showPassword")}
      </label>
      <button className="primary" disabled={busy}>{busy ? t("working") : submitLabel}</button>
    </form>
  );
}
