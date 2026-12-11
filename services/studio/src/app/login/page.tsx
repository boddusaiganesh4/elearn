"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { t } from "@/i18n";
import { ErrorAlert, Field } from "@/components/common";
import { post } from "@/lib/web/api";

/** Email and password sign-in, with a forgot-password link. No puzzles or CAPTCHAs (WCAG 3.3.8). */
export default function Login() {
  const router = useRouter();
  const [mode, setMode] = useState<"signin" | "forgot">("signin");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [show, setShow] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);
  const [notice, setNotice] = useState("");

  useEffect(() => {
    // After a password reset the reset page sends people here with ?reset=1.
    // eslint-disable-next-line react-hooks/set-state-in-effect -- read the query once on mount (no SSR access to the URL)
    if (new URLSearchParams(window.location.search).get("reset") === "1") setNotice(t("resetDone"));
  }, []);

  async function run(fn: () => Promise<void>) {
    setBusy(true);
    setError(null);
    try {
      await fn();
    } catch (e) {
      setError(e);
    } finally {
      setBusy(false);
    }
  }

  const signIn = (e: React.FormEvent) => {
    e.preventDefault();
    void run(async () => {
      await post("/v1/auth/login", { email, password });
      router.replace("/");
    });
  };

  const forgot = (e: React.FormEvent) => {
    e.preventDefault();
    void run(async () => {
      await post("/v1/auth/forgot", { email });
      setSent(true);
    });
  };

  const switchTo = (m: "signin" | "forgot") => {
    setMode(m);
    setError(null);
    setSent(false);
    setNotice("");
  };

  if (mode === "forgot") {
    return (
      <div className="page page-narrow">
        <h1>{t("forgotTitle")}</h1>
        <ErrorAlert error={error} />
        {sent ? (
          <section className="card stack">
            <p className="notice ok" role="status">{t("forgotSent")}</p>
            <button type="button" onClick={() => switchTo("signin")}>{t("backToSignIn")}</button>
          </section>
        ) : (
          <form className="card stack" onSubmit={forgot} noValidate>
            <p className="hint">{t("forgotHelp")}</p>
            <Field id="fe" label={t("email")}>
              <input id="fe" type="email" autoComplete="username" required value={email} onChange={(e) => setEmail(e.target.value)} />
            </Field>
            <button className="primary" disabled={busy || !email.trim()}>{t("sendResetLink")}</button>
            <button type="button" className="link" onClick={() => switchTo("signin")}>{t("backToSignIn")}</button>
          </form>
        )}
      </div>
    );
  }

  return (
    <div className="page page-narrow">
      <h1>{t("loginTitle")}</h1>
      {notice && <p className="notice ok" role="status">{notice}</p>}
      <ErrorAlert error={error} />
      <form className="card stack" onSubmit={signIn} noValidate>
        <p className="hint">{t("loginHelp")}</p>
        <Field id="le" label={t("email")}>
          <input id="le" type="email" autoComplete="username" required value={email} onChange={(e) => setEmail(e.target.value)} />
        </Field>
        <Field id="lp" label={t("password")}>
          <input id="lp" type={show ? "text" : "password"} autoComplete="current-password" required value={password} onChange={(e) => setPassword(e.target.value)} />
        </Field>
        <label className="check">
          <input type="checkbox" checked={show} onChange={(e) => setShow(e.target.checked)} /> {t("showPassword")}
        </label>
        <button className="primary" disabled={busy || !email.trim() || !password}>{t("signIn")}</button>
        <button type="button" className="link" onClick={() => switchTo("forgot")}>{t("forgotLink")}</button>
      </form>
    </div>
  );
}
