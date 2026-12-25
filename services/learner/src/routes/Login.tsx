import { useEffect, useRef, useState } from "react";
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

/** The scene above every sign-in screen: the app's name, whether the phone is online, and the app language. */
/** Light icons in the phone's status bar while the scene is under it. */
const StatusIcons = () => (useScenePlace(), null);

function AuthScene() {
  return (
    <div className="login-scene">
      <Scene name="book">
        <StatusIcons />
        <div className="login-brand">
          <span className="brand-tile" aria-hidden="true"><BrandMark size={30} /></span>
          <strong>{brand.name}</strong>
          <em className="ai-badge" aria-hidden="true">{brand.badge}</em>
        </div>
      </Scene>
      <AuthTop />
    </div>
  );
}

/** The top row of the sign-in screens: whether the phone is online, and the app language. */
function AuthTop() {
  const app = useApp();
  return (
    <div className="login-top">
      <span className={`net ${app.online ? "on" : "off"}`} role="status">{app.online ? t("net.online") : `● ${t("net.offline")}`}</span>
      <div className="lang-seg" role="group" aria-label={t("join.language")}>
        {(["en", "hi"] as const).map((l) => (
          <button key={l} type="button" lang={l} aria-pressed={app.profile.uiLang === l} onClick={() => void app.patchProfile({ uiLang: l })}>
            {l === "en" ? "English" : "हिन्दी"}
          </button>
        ))}
      </div>
    </div>
  );
}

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
    <div className="login-screen">
      <AuthScene />
      <div className="login-main">
        {error ? (
          <>
            <p role="alert" className="error-text">{error}</p>
            <button type="button" className="btn" onClick={() => navigate("/login", { replace: true })}>{t("login.back")}</button>
          </>
        ) : (
          <p role="status">{t("login.working")}</p>
        )}
      </div>
    </div>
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
      <div className="login-screen">
        <AuthScene />
        <div className="login-main forgot">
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
      </div>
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
    <div className="login-screen">
      <AuthScene />
      <div className="login-main">
        <h1 className="login-title">{t("login.welcome")}</h1>
        <p className="muted login-sub">{t("login.welcome_help")}</p>
        {app.profile.sessionExpired && <p className="banner" role="status">{t("login.expired")}</p>}
        <form className="login-form" noValidate aria-label={t("login.title")} onSubmit={(e) => { e.preventDefault(); void run(() => app.signIn(email.trim(), password)); }}>
          <label htmlFor="le">{t("login.email")}</label>
          <div className="field">
            <Icon name="mail" size={20} />
            <input id="le" type="email" autoComplete="username" inputMode="email" autoCapitalize="none" spellCheck={false} placeholder={t("login.email_ph")} value={email} onChange={(e) => setEmail(e.target.value)} />
          </div>
          <div className="label-row">
            <label htmlFor="lp">{t("login.password")}</label>
            <button type="button" className="link-btn plain" onClick={() => { setMode("forgot"); setError(""); }}>{t("login.forgot")}</button>
          </div>
          <div className="field">
            <Icon name="lock" size={20} />
            <input id="lp" type={show ? "text" : "password"} autoComplete="current-password" autoCapitalize="none" value={password} onChange={(e) => setPassword(e.target.value)} aria-describedby={error ? "login-err" : undefined} aria-invalid={error ? true : undefined} />
            <button type="button" className="field-toggle" aria-label={show ? t("login.hide") : t("login.show")} aria-pressed={show} onClick={() => setShow((v) => !v)}>
              <Icon name={show ? "eye-off" : "eye"} size={20} />
            </button>
          </div>
          {error && <p id="login-err" role="alert" className="error-text">{error}</p>}
          <button type="submit" className="btn login-cta" disabled={busy || !email.trim() || !password}>
            {busy ? t("common.loading") : <>{t("login.button")} <Icon name="arrow" size={20} /></>}
          </button>
        </form>
        <div className="or-rule" role="separator"><span>{t("login.or")}</span></div>
        <div className="provider-pair">
          <button type="button" className="btn ghost" aria-label={t("login.google")} disabled={busy} onClick={() => void withProvider("google")}><GoogleLogo /> Google</button>
          <button type="button" className="btn ghost" aria-label={t("login.microsoft")} disabled={busy} onClick={() => void withProvider("microsoft")}><MicrosoftLogo /> Microsoft</button>
        </div>
        <p className="login-help"><Icon name="key" size={20} /> <span>{t("login.help")}</span></p>
      </div>
      <footer className="login-foot">
        <span>{brand.tagline}</span>
        <span aria-hidden="true">·</span>
        <button type="button" className="link-btn plain" onClick={() => go("/privacy")}>{t("nav.privacy")}</button>
      </footer>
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
    <div className="scene-page home">
      <OverBar brand={<span className="brand"><BrandMark />{brand.name}<em className="ai-badge" aria-hidden="true">{brand.badge}</em></span>} />
      <Scene name="book" className="hero" sea={
        <>
          <h2 className="sc-title"><b>{t("login.no_class_title")}</b></h2>
          <p className="sc-note">{t("login.no_class_help", { email: app.profile.account?.email ?? "" })}</p>
          <button type="button" className="btn glow" disabled={busy || !app.online} onClick={() => { setBusy(true); void app.syncClasses().finally(() => setBusy(false)); }}>
            {busy ? t("common.loading") : t("login.check_again")}
          </button>
          <button type="button" className="btn on-sea" onClick={() => void app.signOut()}>{t("login.sign_out")}</button>
        </>
      }>
        <h1>{t("home.welcome", { name: brand.name })}</h1>
      </Scene>
    </div>
  );
}
