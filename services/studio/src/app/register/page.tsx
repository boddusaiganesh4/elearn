"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { type Key } from "@/i18n";
import { AuthCard } from "@/components/AuthLayout";
import { PendingNotice } from "@/components/PendingLesson";
import { Divider, LegalDialog, PasswordInput, SocialButtons, StrengthMeter, useAuthConfig, type Provider } from "@/components/AuthParts";
import { ErrorAlert, Field } from "@/components/common";
import { Icon, type IconName } from "@/components/icons";
import { ApiProblem, get, post } from "@/lib/web/api";
import { useT } from "@/lib/web/locale";

type Pending = { provider: Provider; name: string; email: string };

/**
 * A teacher or reviewer makes their own account: by email and password, or with Google or Microsoft (then this page,
 * opened as ?finish=1, asks only for what the provider could not tell us). The school admin verifies it afterwards.
 */
export default function Register() {
  const t = useT();
  const router = useRouter();
  const config = useAuthConfig();
  const [pending, setPending] = useState<Pending | null>(null);
  const [v, setV] = useState({ name: "", email: "", role: "teacher", school: "", password: "" });
  const [accept, setAccept] = useState(false);
  const [legal, setLegal] = useState<"terms" | "privacy" | null>(null);
  const [error, setError] = useState<unknown>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (new URLSearchParams(window.location.search).get("finish") !== "1") return;
    get<Pending>("/v1/auth/oauth/pending")
      .then((p) => { setPending(p); setV((x) => ({ ...x, name: p.name, email: p.email })); })
      .catch(setError);
  }, []);

  const set = (key: keyof typeof v) => (value: string) => setV((x) => ({ ...x, [key]: value }));
  const fieldError = (path: string, label: string) => {
    const found = error instanceof ApiProblem ? error.problem.errors?.find((e) => e.path === path)?.message : undefined;
    return found ? `${label}: ${found}` : undefined;
  };
  const min = config?.passwordMinLength ?? 8;

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await post("/v1/auth/register", { name: v.name, role: v.role, school: v.school, acceptTerms: accept, ...(pending ? { useProvider: true } : { email: v.email, password: v.password }) });
      router.replace("/");
    } catch (err) {
      setError(err);
      setBusy(false);
    }
  }

  const input = (id: string, key: "name" | "email" | "school", icon: IconName, label: Key, example: Key, path: string, type = "text", autoComplete = "off") => (
    <Field id={id} label={t(label)} error={fieldError(path, t(label))}>
      <span className="input-icon">
        <Icon name={icon} size={18} />
        <input id={id} type={type} autoComplete={autoComplete} required placeholder={t(example)} value={v[key]} readOnly={key === "email" && !!pending}
          aria-invalid={!!fieldError(path, "") || undefined} onChange={(e) => set(key)(e.target.value)} />
      </span>
    </Field>
  );

  if (config && !config.selfSignup) {
    return (
      <AuthCard strip={t("registerStrip")} title={t("registerHeading")} help={t("signupOff")}>
        <Link className="btn" href="/login">{t("backToSignIn")}</Link>
      </AuthCard>
    );
  }

  return (
    <AuthCard strip={t("registerStrip")} badge={t("registerBadge")} title={t("registerHeading")} help={pending ? t("registerFinishSub") : t("registerSub")}>
      <PendingNotice text="pendingBeforeSignIn" />
      <ErrorAlert error={error} />
      {!pending && (
        <>
          <SocialButtons config={config} label="signUpWith" />
          <Divider text={t("orRegister")} />
        </>
      )}
      <form className="stack" onSubmit={(e) => void submit(e)} noValidate>
        {input("rn", "name", "people", "fullName", "fullNameExample", "/name", "text", "name")}
        {input("re", "email", "mail", "schoolEmail", "emailExample", "/email", "email", "email")}
        <div className="auth-pair">
          <Field id="rr" label={t("yourRole")} error={fieldError("/role", t("yourRole"))}>
            <select id="rr" value={v.role} onChange={(e) => set("role")(e.target.value)}>
              <option value="teacher">{t("roleTeacherOption")}</option>
              <option value="reviewer">{t("roleReviewerOption")}</option>
            </select>
          </Field>
          <Field id="rs" label={t("schoolLabel")} error={fieldError("/school", t("schoolLabel"))}>
            <input id="rs" autoComplete="organization" required placeholder={t("schoolExample")} value={v.school} aria-invalid={!!fieldError("/school", "") || undefined} onChange={(e) => set("school")(e.target.value)} />
          </Field>
        </div>
        {!pending && (
          <Field id="rp" label={t("choosePassword")} error={fieldError("/password", t("choosePassword"))}>
            <PasswordInput id="rp" autoComplete="new-password" describedBy="rp-strength" invalid={!!fieldError("/password", "")} value={v.password} onChange={set("password")} />
            <StrengthMeter id="rp-strength" password={v.password} min={min} email={v.email} />
          </Field>
        )}
        <div className="field">
          <div className="auth-agree">
            <input id="ra" type="checkbox" checked={accept} aria-invalid={!!fieldError("/acceptTerms", "") || undefined} onChange={(e) => setAccept(e.target.checked)} />
            <span>
              <label htmlFor="ra">{t("agreePre")}</label>{" "}
              <button type="button" className="link" onClick={() => setLegal("terms")}>{t("termsLink")}</button>{" "}
              {t("agreeAnd")}{" "}
              <button type="button" className="link" onClick={() => setLegal("privacy")}>{t("privacyLink")}</button>
            </span>
          </div>
          {fieldError("/acceptTerms", "") && <div className="field-error">{fieldError("/acceptTerms", t("termsLink"))}</div>}
        </div>
        <button className="primary auth-submit" disabled={busy}>{busy ? t("working") : t("createFree")} <Icon name="arrow" size={18} /></button>
      </form>
      <p className="auth-foot"><Icon name="check" size={18} /> <span>{t("verifiedNote")}</span></p>
      <p className="auth-switch">{t("haveAccount")} <Link href="/login">{t("loginStrip")}</Link></p>
      {legal && <LegalDialog which={legal} onClose={() => setLegal(null)} />}
    </AuthCard>
  );
}
