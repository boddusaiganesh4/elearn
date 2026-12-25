import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import brand from "@brand";
import { BrandMark, Icon } from "../components/Icon";
import { Scene } from "../components/Scene";
import { OverBar, useScenePlace } from "../components/OverBar";
import { GoogleLogo, MicrosoftLogo } from "../components/ProviderLogos";
import { AccountError, exchangeOAuthCode, forgotPassword, passwordMinLength, resetPassword, type Provider } from "../api/account";
import { NetworkError } from "../api/http";
import { t } from "../i18n";
import { parseAnswer, startProviderSignIn } from "../lib/oauth";
import { useApp } from "../state/app";
import { go, navigate } from "../state/hooks";

/** Google or Microsoft did not sign the person in; `code` is what the studio said (provider_off, cancelled, failed, link_first, disabled, staff, no_account). */
class OAuthProblem extends Error {
  constructor(readonly code: string, readonly provider: string) {
    super(code);
  }
}
const OAUTH_CODES = ["provider_off", "cancelled", "failed", "link_first", "disabled", "staff", "no_account"];
const PROVIDER_NAME: Record<string, string> = { google: "Google", microsoft: "Microsoft" };

function messageOf(e: unknown): string {
  if (e instanceof OAuthProblem) return t(`oauth.${OAUTH_CODES.includes(e.code) ? e.code : "failed"}`, { provider: PROVIDER_NAME[e.provider] ?? "" });
  if (e instanceof NetworkError) return t("login.offline");
  if (e instanceof AccountError) {
    if (e.status === 401) return t("login.wrong");
    if (e.status === 429) return t("login.too_many");
    return e.message;
  }
  return t("login.failed");
}

/** Light icons in the phone's status bar while the scene is under it. */
const StatusIcons = () => (useScenePlace(), null);

/** Every page before the app itself: the scene with the app's name and the app language, then the page. */
function Entry({ children, foot }: { children: ReactNode; foot?: ReactNode }) {
  const app = useApp();
  return (
    <div className="login-screen">
      <div className="login-scene">
        <Scene name="book"><StatusIcons /></Scene>
        <div className="login-top">
          <span className="login-brand"><BrandMark size={32} /><strong>{brand.name}</strong><em className="ai-badge" aria-hidden="true">{brand.badge}</em></span>
          <div className="lang-seg" role="group" aria-label={t("join.language")}>
            {(["en", "hi"] as const).map((l) => (
              <button key={l} type="button" lang={l} aria-pressed={app.profile.uiLang === l} onClick={() => void app.patchProfile({ uiLang: l })}>
                {l === "en" ? "English" : "हिन्दी"}
              </button>
            ))}
          </div>
          <span className={app.online ? "sr-only" : "net off"} role="status">{app.online ? "" : t("net.offline")}</span>
        </div>
      </div>
      <div className="login-main">{children}</div>
      {foot}
    </div>
  );
}

/** One field under its name. */
function Field({ label, error, children, ...input }: { label: string; error?: string; children?: ReactNode } & React.InputHTMLAttributes<HTMLInputElement>) {
  const id = useId();
  return (
    <div className="field">
      <label htmlFor={id}>{label}</label>
      <input id={id} autoCapitalize="none" spellCheck={false} aria-describedby={error ? "form-err" : undefined} aria-invalid={error ? true : undefined} {...input} />
      {children}
    </div>
  );
}
const Wrong = ({ error }: { error: string }) => (error ? <p id="form-err" role="alert" className="error-text">{error}</p> : null);

/** Where the web page lands after Google or Microsoft (#/oauth?...): swaps the one-time code for the session, or says what went wrong. */
export function OAuthReturn({ query }: { query?: string }) {
  const app = useApp();
  const [error, setError] = useState("");
  const done = useRef<string | null>(null);
  useEffect(() => {
    if (done.current === (query ?? "")) return;
    done.current = query ?? "";
    const provider = new URLSearchParams(query ?? "").get("provider") ?? "";
    void (async () => {
      try {
        const answer = parseAnswer(query ?? "");
        if (!answer.ok) throw new OAuthProblem(answer.error, provider);
        await app.signInWith(await exchangeOAuthCode(answer.code));
        navigate("/", { replace: true });
      } catch (e) {
        setError(messageOf(e));
      }
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [query]);
  return (
    <Entry>
      {error ? (
        <>
          <p role="alert" className="error-text">{error}</p>
          <button type="button" className="btn" onClick={() => navigate("/login", { replace: true })}>{t("login.back")}</button>
        </>
      ) : (
        <p role="status">{t("login.working")}</p>
      )}
    </Entry>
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

  const emailField = <Field label={t("login.email")} error={error} type="email" autoComplete="username" inputMode="email" placeholder={t("login.email_ph")} value={email} onChange={(e) => setEmail(e.target.value)} />;
  if (mode !== "signin") {
    const back = <button type="button" className="link-btn" onClick={() => { setMode("signin"); setError(""); }}>{t("login.back")}</button>;
    return (
      <Entry>
        <h1>{t("login.forgot_title")}</h1>
        {mode === "sent" ? (
          <>
            <p role="status">{t("login.forgot_sent")}</p>
            {back}
          </>
        ) : (
          <form className="login-form" noValidate onSubmit={(e) => { e.preventDefault(); void run(async () => { await forgotPassword(email.trim()); setMode("sent"); }); }}>
            <p className="muted">{t("login.forgot_help")}</p>
            {emailField}
            <Wrong error={error} />
            <button type="submit" className="btn" disabled={busy || !email.trim()}>{busy ? t("common.loading") : t("login.send_link")}</button>
            {back}
          </form>
        )}
      </Entry>
    );
  }

  /** Continue with Google or Microsoft. On Android a browser tab opens and the app is reopened with the answer. */
  const withProvider = (provider: Provider) =>
    run(async () => {
      const answer = await startProviderSignIn(provider);
      if (answer === "left") return; // the web page itself went to the provider; it comes back to #/oauth
      if (!answer.ok) throw new OAuthProblem(answer.error, provider);
      await app.signInWith(await exchangeOAuthCode(answer.code));
    });

  return (
    <Entry foot={
      <footer className="login-foot">
        <span>{brand.tagline}</span>
        <span aria-hidden="true">·</span>
        <button type="button" className="link-btn" onClick={() => go("/privacy")}>{t("nav.privacy")}</button>
      </footer>
    }>
      <h1>{t("login.welcome")}</h1>
      <p className="muted">{t("login.welcome_help")}</p>
      {app.profile.sessionExpired && <p className="banner" role="status">{t("login.expired")}</p>}
      <form className="login-form" noValidate aria-label={t("login.title")} onSubmit={(e) => { e.preventDefault(); void run(() => app.signIn(email.trim(), password)); }}>
        {emailField}
        <Field label={t("login.password")} error={error} type={show ? "text" : "password"} autoComplete="current-password" placeholder={t("login.password_ph")} value={password} onChange={(e) => setPassword(e.target.value)}>
          <button type="button" className="icon-btn ghost" aria-label={show ? t("login.hide") : t("login.show")} aria-pressed={show} onClick={() => setShow((v) => !v)}>
            <Icon name={show ? "eye-off" : "eye"} />
          </button>
        </Field>
        <button type="button" className="link-btn end" onClick={() => { setMode("forgot"); setError(""); }}>{t("login.forgot")}</button>
        <Wrong error={error} />
        <button type="submit" className="btn" disabled={busy || !email.trim() || !password}>{t(busy ? "common.loading" : "login.button")}</button>
      </form>
      <div className="or-rule" role="separator"><span>{t("login.or")}</span></div>
      <div className="pair">
        <button type="button" className="btn ghost" aria-label={t("login.google")} disabled={busy} onClick={() => void withProvider("google")}><GoogleLogo /> Google</button>
        <button type="button" className="btn ghost" aria-label={t("login.microsoft")} disabled={busy} onClick={() => void withProvider("microsoft")}><MicrosoftLogo /> Microsoft</button>
      </div>
      <p className="muted small center">{t("login.help")}</p>
    </Entry>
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
    <form className="login-form" noValidate onSubmit={(e) => void submit(e)}>
      {askCurrent && <Field label={t("login.current")} type={type} autoComplete="current-password" value={v.current} onChange={(e) => setV({ ...v, current: e.target.value })} />}
      <Field label={t("login.new")} type={type} autoComplete="new-password" value={v.password} onChange={(e) => setV({ ...v, password: e.target.value })} aria-describedby="pn-help">
        <p id="pn-help" className="muted small">{t("login.rules", { n: min })}</p>
      </Field>
      <Field label={t("login.again")} error={error} type={type} autoComplete="new-password" value={v.again} onChange={(e) => setV({ ...v, again: e.target.value })} />
      <label className="check">
        <input type="checkbox" checked={show} onChange={(e) => setShow(e.target.checked)} />
        <span>{t("login.show")}</span>
      </label>
      <Wrong error={error} />
      <button type="submit" className="btn" disabled={busy || !v.password || !v.again || (askCurrent && !v.current)}>{busy ? t("common.loading") : submitLabel}</button>
    </form>
  );
}

/** After signing in with a temporary password from the teacher. */
export function ChoosePassword() {
  const app = useApp();
  return (
    <Entry>
      <h1>{t("login.choose_title")}</h1>
      <p className="muted">{t("login.choose_help", { name: app.profile.account?.name ?? "" })}</p>
      <NewPasswordForm askCurrent submitLabel={t("login.save")} onSubmit={(current, password) => app.setPassword(current, password)} />
      <button type="button" className="link-btn" onClick={() => void app.signOut()}>{t("login.sign_out")}</button>
    </Entry>
  );
}

/** The page a reset email links to: #/reset?token=… */
export function Reset({ token }: { token?: string }) {
  const [done, setDone] = useState(false);
  return (
    <Entry>
      <h1>{t("login.reset_title")}</h1>
      {done ? (
        <>
          <p role="status">{t("login.reset_done")}</p>
          <button type="button" className="btn" onClick={() => go("/login")}>{t("login.button")}</button>
        </>
      ) : token ? (
        <NewPasswordForm askCurrent={false} submitLabel={t("login.save")} onSubmit={async (_c, password) => { await resetPassword(token, password); setDone(true); }} />
      ) : (
        <>
          <p role="alert" className="error-text">{t("login.reset_bad")}</p>
          <button type="button" className="btn" onClick={() => go("/login")}>{t("login.back")}</button>
        </>
      )}
    </Entry>
  );
}

/** Signed in, with no class on the phone: the teacher has not added the student yet, or the classes could not be fetched. */
export function NoClass() {
  const app = useApp();
  const [busy, setBusy] = useState(false);
  const cut = app.classCheck === "failed" || !app.online;
  const asking = !cut && app.classCheck === "asking";
  return (
    <div className="scene-page home">
      <OverBar brand={<span className="brand"><BrandMark />{brand.name}<em className="ai-badge" aria-hidden="true">{brand.badge}</em></span>} />
      <Scene name="book" className="hero" sea={
        <>
          <h2 className="sc-title" role={asking ? "status" : undefined}><b>{t(asking ? "login.asking" : cut ? "login.no_net_title" : "login.no_class_title")}</b></h2>
          {!asking && <p className="sc-note">{t(cut ? "login.no_net_help" : "login.no_class_help", { email: app.profile.account?.email ?? "" })}</p>}
          {!asking && <button type="button" className="btn glow" disabled={busy || !app.online} onClick={() => { setBusy(true); void app.syncClasses().finally(() => setBusy(false)); }}>
            {t(busy ? "common.loading" : cut ? "login.try_again" : "login.check_again")}
          </button>}
          <button type="button" className="btn on-sea" onClick={() => void app.signOut()}>{t("login.sign_out")}</button>
        </>
      }>
        <h1>{t("home.welcome", { name: brand.name })}</h1>
      </Scene>
    </div>
  );
}
