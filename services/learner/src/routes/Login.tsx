import { useEffect, useState } from "react";
import brand from "@brand";
import { BrandMark, Icon } from "../components/Icon";
import { AccountError, forgotPassword, passwordMinLength, resetPassword } from "../api/account";
import { NetworkError } from "../api/http";
import { t } from "../i18n";
import { useApp } from "../state/app";
import { go } from "../state/hooks";

function messageOf(e: unknown): string {
  if (e instanceof NetworkError) return t("login.offline");
  if (e instanceof AccountError) {
    if (e.status === 401) return t("login.wrong");
    if (e.status === 429) return t("login.too_many");
    return e.message;
  }
  return t("login.failed");
}

function LanguagePick() {
  const app = useApp();
  return (
    <fieldset className="lang-pick">
      <legend>{t("join.language")}</legend>
      {(["en", "hi"] as const).map((l) => (
        <label key={l} className="option">
          <input type="radio" name="uilang" checked={app.profile.uiLang === l} onChange={() => void app.patchProfile({ uiLang: l })} />
          <span lang={l}>{l === "en" ? "English" : "हिन्दी"}</span>
        </label>
      ))}
    </fieldset>
  );
}

/** Email and password sign-in for students, with "forgot password". No puzzles (WCAG 3.3.8). */
export function Login() {
  const app = useApp();
  const [mode, setMode] = useState<"signin" | "forgot" | "sent">("signin");
  const [email, setEmail] = useState(app.profile.account?.email ?? "");
  const [password, setPassword] = useState("");
  const [show, setShow] = useState(false);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const run = async (fn: () => Promise<void>) => {
    setBusy(true);
    setError("");
    try {
      await fn();
    } catch (e) {
      setError(messageOf(e));
    } finally {
      setBusy(false);
    }
  };

  if (mode !== "signin") {
    return (
      <div className="join pad">
        <h1>{t("login.forgot_title")}</h1>
        {mode === "sent" ? (
          <div className="card">
            <p role="status">{t("login.forgot_sent")}</p>
            <button type="button" className="btn" onClick={() => setMode("signin")}>{t("login.back")}</button>
          </div>
        ) : (
          <form className="card" noValidate onSubmit={(e) => { e.preventDefault(); void run(async () => { await forgotPassword(email.trim()); setMode("sent"); }); }}>
            <p className="muted">{t("login.forgot_help")}</p>
            <label htmlFor="fe">{t("login.email")}</label>
            <input id="fe" type="email" autoComplete="username" inputMode="email" spellCheck={false} value={email} onChange={(e) => setEmail(e.target.value)} aria-describedby={error ? "fe-err" : undefined} aria-invalid={error ? true : undefined} />
            {error && <p id="fe-err" role="alert" className="error-text">{error}</p>}
            <button type="submit" className="btn" disabled={busy || !email.trim()}>{busy ? t("common.loading") : t("login.send_link")}</button>
            <button type="button" className="link-btn" onClick={() => { setMode("signin"); setError(""); }}>{t("login.back")}</button>
          </form>
        )}
      </div>
    );
  }

  return (
    <div className="join auth pad">
      <div className="auth-hero">
        <span className="auth-logo" aria-hidden="true"><BrandMark /></span>
        <h1>{brand.name}</h1>
        <p className="muted">{brand.tagline}</p>
      </div>
      {app.profile.sessionExpired && <p className="banner" role="status">{t("login.expired")}</p>}
      <form className="card auth-card" noValidate aria-label={t("login.title")} onSubmit={(e) => { e.preventDefault(); void run(() => app.signIn(email.trim(), password)); }}>
        <span className="auth-strip" aria-hidden="true" />
        <div className="auth-body">
          <span className="eyebrow">{t("login.eyebrow")}</span>
          <h2 className="auth-title">{t("login.welcome")}</h2>
          <p className="muted">{t("login.welcome_help")}</p>
          <label htmlFor="le">{t("login.email")}</label>
          <div className="field">
            <Icon name="mail" size={18} />
            <input id="le" type="email" autoComplete="username" inputMode="email" autoCapitalize="none" spellCheck={false} value={email} onChange={(e) => setEmail(e.target.value)} />
          </div>
          <label htmlFor="lp">{t("login.password")}</label>
          <div className="field">
            <Icon name="lock" size={18} />
            <input id="lp" type={show ? "text" : "password"} autoComplete="current-password" autoCapitalize="none" value={password} onChange={(e) => setPassword(e.target.value)} aria-describedby={error ? "login-err" : undefined} aria-invalid={error ? true : undefined} />
            <button type="button" className="field-toggle" aria-label={show ? t("login.hide") : t("login.show")} aria-pressed={show} onClick={() => setShow((v) => !v)}>
              <Icon name={show ? "eye-off" : "eye"} size={18} />
            </button>
          </div>
          {error && <p id="login-err" role="alert" className="error-text">{error}</p>}
          <p className="muted small">{t("login.help")}</p>
          <button type="submit" className="btn" disabled={busy || !email.trim() || !password}>
            {busy ? t("common.loading") : <>{t("login.button")} <Icon name="arrow" size={18} /></>}
          </button>
          <button type="button" className="link-btn" onClick={() => { setMode("forgot"); setError(""); }}>{t("login.forgot")}</button>
        </div>
      </form>
      <div className="auth-foot">
        <LanguagePick />
        <button type="button" className="link-btn" onClick={() => go("/privacy")}>{t("nav.privacy")}</button>
      </div>
    </div>
  );
}

/** New password typed twice. Used for a temporary password, a reset link and Settings. */
export function NewPasswordForm({ askCurrent, submitLabel, onSubmit }: { askCurrent: boolean; submitLabel: string; onSubmit: (current: string, password: string) => Promise<void> }) {
  const [min, setMin] = useState(8);
  const [v, setV] = useState({ current: "", password: "", again: "" });
  const [show, setShow] = useState(false);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  useEffect(() => { void passwordMinLength().then(setMin); }, []);
  const type = show ? "text" : "password";

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (v.password !== v.again) {
      setError(t("login.mismatch"));
      return;
    }
    setBusy(true);
    setError("");
    try {
      await onSubmit(v.current, v.password);
      setV({ current: "", password: "", again: "" });
    } catch (err) {
      setError(err instanceof AccountError && (err.fields.password || err.fields.current) ? `${err.message} (${err.fields.password ?? err.fields.current})` : messageOf(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <form className="card" noValidate onSubmit={(e) => void submit(e)}>
      {askCurrent && (
        <>
          <label htmlFor="pc">{t("login.current")}</label>
          <input id="pc" type={type} autoComplete="current-password" value={v.current} onChange={(e) => setV({ ...v, current: e.target.value })} />
        </>
      )}
      <label htmlFor="pn">{t("login.new")}</label>
      <input id="pn" type={type} autoComplete="new-password" value={v.password} onChange={(e) => setV({ ...v, password: e.target.value })} aria-describedby="pn-help" />
      <p id="pn-help" className="muted small">{t("login.rules", { n: min })}</p>
      <label htmlFor="pa">{t("login.again")}</label>
      <input id="pa" type={type} autoComplete="new-password" value={v.again} onChange={(e) => setV({ ...v, again: e.target.value })} aria-describedby={error ? "pw-err" : undefined} aria-invalid={error ? true : undefined} />
      <label className="check">
        <input type="checkbox" checked={show} onChange={(e) => setShow(e.target.checked)} />
        <span>{t("login.show")}</span>
      </label>
      {error && <p id="pw-err" role="alert" className="error-text">{error}</p>}
      <button type="submit" className="btn" disabled={busy || !v.password || !v.again || (askCurrent && !v.current)}>{busy ? t("common.loading") : submitLabel}</button>
    </form>
  );
}

/** After signing in with a temporary password from the teacher. */
export function ChoosePassword() {
  const app = useApp();
  return (
    <div className="join pad">
      <h1>{t("login.choose_title")}</h1>
      <p>{t("login.choose_help", { name: app.profile.account?.name ?? "" })}</p>
      <NewPasswordForm askCurrent submitLabel={t("login.save")} onSubmit={(current, password) => app.setPassword(current, password)} />
      <button type="button" className="link-btn" onClick={() => void app.signOut()}>{t("login.sign_out")}</button>
    </div>
  );
}

/** The page a reset email links to: #/reset?token=… */
export function Reset({ token }: { token?: string }) {
  const [done, setDone] = useState(false);
  return (
    <div className="join pad">
      <h1>{t("login.reset_title")}</h1>
      {done ? (
        <div className="card">
          <p role="status">{t("login.reset_done")}</p>
          <button type="button" className="btn" onClick={() => go("/login")}>{t("login.button")}</button>
        </div>
      ) : token ? (
        <NewPasswordForm askCurrent={false} submitLabel={t("login.save")} onSubmit={async (_c, password) => { await resetPassword(token, password); setDone(true); }} />
      ) : (
        <div className="card">
          <p role="alert">{t("login.reset_bad")}</p>
          <button type="button" className="btn" onClick={() => go("/login")}>{t("login.back")}</button>
        </div>
      )}
    </div>
  );
}

/** Signed in, but the teacher has not added this student to a class yet. */
export function NoClass() {
  const app = useApp();
  const [busy, setBusy] = useState(false);
  return (
    <div className="join pad">
      <h1>{t("login.no_class_title")}</h1>
      <div className="card">
        <p>{t("login.no_class_help", { email: app.profile.account?.email ?? "" })}</p>
        <button type="button" className="btn" disabled={busy || !app.online} onClick={() => { setBusy(true); void app.syncClasses().finally(() => setBusy(false)); }}>
          {busy ? t("common.loading") : t("login.check_again")}
        </button>
        <button type="button" className="link-btn" onClick={() => void app.signOut()}>{t("login.sign_out")}</button>
      </div>
    </div>
  );
}
