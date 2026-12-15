"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { type Key } from "@/i18n";
import { AuthCard } from "@/components/AuthLayout";
import { Divider, PasswordInput, PROVIDER_NAMES, SocialButtons, useAuthConfig, type Provider } from "@/components/AuthParts";
import { ErrorAlert, Field } from "@/components/common";
import { Icon } from "@/components/icons";
import { post } from "@/lib/web/api";
import { useT } from "@/lib/web/locale";

const LEARNER_ORIGIN = process.env.NEXT_PUBLIC_LEARNER_ORIGIN ?? "http://localhost:5105";

/** What a Google or Microsoft sign-in can come back with (?error=). */
const OAUTH_ERRORS = ["provider_off", "expired", "cancelled", "failed", "link_first", "disabled", "student", "no_account"];

/** Sign in with Google, Microsoft, or email and password, with a forgot-password link. No puzzles or CAPTCHAs (WCAG 3.3.8). */
export default function Login() {
  const t = useT();
  const router = useRouter();
  const config = useAuthConfig();
  const [mode, setMode] = useState<"signin" | "forgot">("signin");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<unknown>(null);
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);
  const [reset, setReset] = useState(false);
  const [deleted, setDeleted] = useState(false);
  const [came, setCame] = useState<{ error: string; provider: string } | null>(null);

  useEffect(() => {
    const query = new URLSearchParams(window.location.search);
    // eslint-disable-next-line react-hooks/set-state-in-effect -- read the query once on mount (no SSR access to the URL)
    setReset(query.get("reset") === "1");
    setDeleted(query.get("deleted") === "1");
    const failed = query.get("error");
    const provider = PROVIDER_NAMES[query.get("provider") as Provider] ?? "";
    if (failed && OAUTH_ERRORS.includes(failed)) setCame({ error: failed, provider });
    if (failed) window.history.replaceState(null, "", "/login");
  }, []);

  async function run(fn: () => Promise<void>) {
    setBusy(true);
    setError(null);
    setCame(null);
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
    setReset(false);
    setCame(null);
  };

  const emailField = (id: string) => (
    <Field id={id} label={t("email")}>
      <span className="input-icon">
        <Icon name="mail" size={18} />
        <input id={id} type="email" autoComplete="username" required placeholder={t("emailExample")} value={email} onChange={(e) => setEmail(e.target.value)} />
      </span>
    </Field>
  );

  if (mode === "forgot") {
    return (
      <AuthCard strip={t("loginStrip")} title={t("forgotTitle")} help={sent ? undefined : t("forgotHelp")}>
        <ErrorAlert error={error} />
        {sent ? (
          <div className="stack">
            <p className="notice ok" role="status">{t("forgotSent")}</p>
            <button type="button" onClick={() => switchTo("signin")}>{t("backToSignIn")}</button>
          </div>
        ) : (
          <form className="stack" onSubmit={forgot} noValidate>
            {emailField("fe")}
            <button className="primary auth-submit" disabled={busy || !email.trim()}>{t("sendResetLink")}</button>
            <button type="button" className="link" onClick={() => switchTo("signin")}>{t("backToSignIn")}</button>
          </form>
        )}
      </AuthCard>
    );
  }

  return (
    <AuthCard strip={t("loginStrip")} title={t("loginHeading")} help={t("loginSub")}>
      {reset && <p className="notice ok" role="status">{t("resetDone")}</p>}
      {deleted && <p className="notice ok" role="status">{t("deletedNotice")}</p>}
      {came && <p className="notice" role="alert">{t(`oauth_${came.error}` as Key, { name: came.provider })}</p>}
      <ErrorAlert error={error} />
      <SocialButtons config={config} label="signInWith" />
      <Divider text={t("orSignIn")} />
      <form className="stack" onSubmit={signIn} noValidate>
        {emailField("le")}
        <Field id="lp" label={t("password")}>
          <PasswordInput id="lp" autoComplete="current-password" value={password} onChange={setPassword} />
        </Field>
        <button type="button" className="link auth-forgot" onClick={() => switchTo("forgot")}>{t("forgotLink")}</button>
        <button className="primary auth-submit" disabled={busy || !email.trim() || !password}>
          {busy ? t("working") : t("signIn")} <Icon name="arrow" size={18} />
        </button>
      </form>
      {config?.selfSignup !== false && <p className="auth-switch">{t("newTeacher")} <Link href="/register">{t("createLink")}</Link></p>}
      <p className="auth-foot"><Icon name="cap" size={18} /> <span>{t("signInStudents")} <a href={LEARNER_ORIGIN}>{t("learnerApp")}</a></span></p>
    </AuthCard>
  );
}
