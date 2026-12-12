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
export function PasswordForm({ current, submitLabel, onSubmit, idPrefix = "pw" }: {
  current?: boolean;
  submitLabel: string;
  onSubmit: (v: { current: string; password: string }) => Promise<void>;
  idPrefix?: string;
}) {
  const t = useT();
  const min = usePasswordMin();
  const [v, setV] = useState({ current: "", password: "", again: "" });
  const [show, setShow] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const [mismatch, setMismatch] = useState(false);
  const [busy, setBusy] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    if (v.password !== v.again) {
      setMismatch(true);
      return;
    }
    setMismatch(false);
    setBusy(true);
    try {
      await onSubmit({ current: v.current, password: v.password });
      setV({ current: "", password: "", again: "" });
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
      {current && (
        <Field id={`${idPrefix}-c`} label={t("currentPassword")}>
          <input id={`${idPrefix}-c`} type={type} autoComplete="current-password" required value={v.current} onChange={(e) => setV({ ...v, current: e.target.value })} />
        </Field>
      )}
      <Field id={`${idPrefix}-n`} label={t("newPassword")}>
        <input id={`${idPrefix}-n`} type={type} autoComplete="new-password" required aria-describedby={`${idPrefix}-help`} value={v.password} onChange={(e) => setV({ ...v, password: e.target.value })} />
      </Field>
      <p id={`${idPrefix}-help`} className="hint">{t("passwordRules", { n: min })}</p>
      <Field id={`${idPrefix}-a`} label={t("confirmPassword")} error={mismatch ? t("passwordsDiffer") : undefined}>
        <input id={`${idPrefix}-a`} type={type} autoComplete="new-password" required aria-invalid={mismatch || undefined} aria-describedby={mismatch ? `${idPrefix}-a-err` : undefined} value={v.again} onChange={(e) => setV({ ...v, again: e.target.value })} />
      </Field>
      <label className="check">
        <input type="checkbox" checked={show} onChange={(e) => setShow(e.target.checked)} /> {t("showPassword")}
      </label>
      <button className="primary" disabled={busy || !v.password || !v.again || (current && !v.current)}>{submitLabel}</button>
    </form>
  );
}
