import { useState } from "react";
import { ApiError, NetworkError } from "../api/http";
import brand from "../brand.json";
import { t } from "../i18n";
import { useApp } from "../state/app";
import { go } from "../state/hooks";
import { isValidCode, normaliseCode } from "../sync/classes";

export function Join({ initialCode }: { initialCode?: string }) {
  const app = useApp();
  const [code, setCode] = useState(normaliseCode(initialCode ?? ""));
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const c = normaliseCode(code);
    if (!isValidCode(c)) {
      setError(t("join.invalid"));
      return;
    }
    setBusy(true);
    setError("");
    try {
      await app.join(c);
      go("/");
    } catch (err) {
      setError(err instanceof ApiError && err.status === 404 ? t("join.not_found") : err instanceof NetworkError ? t("join.offline") : t("join.failed"));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="join pad">
      <h1>{t("join.title")}</h1>
      <p className="muted">{brand.tagline}</p>
      <form onSubmit={(e) => void submit(e)} className="card" noValidate>
        <label htmlFor="code">{t("join.label")}</label>
        <input
          id="code"
          value={code}
          onChange={(e) => setCode(normaliseCode(e.target.value))}
          maxLength={6}
          autoCapitalize="characters"
          autoComplete="off"
          spellCheck={false}
          inputMode="text"
          aria-describedby={error ? "code-help code-err" : "code-help"}
          aria-invalid={error ? true : undefined}
          className="code-input"
        />
        <p id="code-help" className="muted small">{t("join.help")}</p>
        {error && <p id="code-err" role="alert" className="error-text">{error}</p>}
        <fieldset className="lang-pick">
          <legend>{t("join.language")}</legend>
          {(["en", "hi"] as const).map((l) => (
            <label key={l} className="option">
              <input type="radio" name="uilang" checked={app.profile.uiLang === l} onChange={() => void app.patchProfile({ uiLang: l })} />
              <span lang={l}>{l === "en" ? "English" : "हिन्दी"}</span>
            </label>
          ))}
        </fieldset>
        <button type="submit" className="btn" disabled={busy}>
          {busy ? t("common.loading") : t("join.button")}
        </button>
      </form>
    </div>
  );
}
