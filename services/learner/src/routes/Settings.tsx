import { useEffect, useRef, useState } from "react";
import { Dialog } from "../components/Dialog";
import { db, deleteChapter, eraseEverything, storageUsed, updateProfile } from "../db/db";
import { t } from "../i18n";
import { formatBytes } from "../lib/crypto";
import type { ReadingLevel } from "../lib/types";
import { useApp } from "../state/app";
import { chapterPath, go, navigate, SETTINGS_SECTIONS, type SettingsSection } from "../state/router";
import { NewPasswordForm } from "./Login";
import { AccountError, deleteAccount } from "../api/account";
import { NetworkError } from "../api/http";
import { DEFAULT_NEW_PER_DAY } from "../lib/srs";
import { exportProgress, importProgress } from "../state/reviews";

const SEG = <T extends number>({ legend, value, options, onChange }: { legend: string; value: T; options: { v: T; label: string }[]; onChange: (v: T) => void }) => (
  <fieldset>
    <legend>{legend}</legend>
    <div className="seg">
      {options.map((o) => (
        <button key={o.v} type="button" className="seg-btn" aria-pressed={value === o.v} onClick={() => onChange(o.v)}>
          {o.label}
        </button>
      ))}
    </div>
  </fieldset>
);

export function Settings({ section = "reading" }: { section?: SettingsSection }) {
  const app = useApp();
  const prefs = app.profile.prefs;
  const [used, setUsed] = useState<Record<string, number>>({});
  const [confirm, setConfirm] = useState<"erase" | string | null>(null);
  const [total, setTotal] = useState("");
  const setPrefs = (patch: Partial<typeof prefs>) => updateProfile({ prefs: { ...prefs, ...patch } });
  const packKey = app.packs.map((p) => `${p.chapterId}@${p.version}`).join();
  const backupInput = useRef<HTMLInputElement>(null);
  const [backupMsg, setBackupMsg] = useState("");

  const saveBackup = async () => {
    const url = URL.createObjectURL(await exportProgress());
    const a = document.createElement("a");
    a.href = url;
    a.download = `progress-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 10000);
    setBackupMsg(t("settings.backup_saved"));
  };
  const loadBackup = async (file?: File) => {
    if (!file) return;
    try {
      const r = await importProgress(await file.text());
      setBackupMsg(t("settings.backup_loaded", { n: r.reviews, chapters: r.chapters }));
    } catch {
      setBackupMsg(t("settings.backup_failed"));
    }
    if (backupInput.current) backupInput.current.value = "";
  };

  useEffect(() => {
    void storageUsed().then(setUsed);
    void navigator.storage?.estimate?.().then((e) => e.usage !== undefined && setTotal(formatBytes(e.usage)));
  }, [packKey]);

  const first = app.packs[0];
  return (
    <div className="settings pad">
      <h1>{t("settings.title")}</h1>
      <nav className="settings-tabs" aria-label={t("settings.sections")}>
        {SETTINGS_SECTIONS.map((id) => (
          <button key={id} type="button" className="nav-link" aria-current={section === id ? "page" : undefined} onClick={() => navigate(`/settings/${id}`, { replace: true })}>
            {t(`settings.tab.${id}`)}
          </button>
        ))}
      </nav>

      {section === "account" && <AccountSection />}

      {section === "reading" && (
      <div className="comfort-grid">
      <section className="card">
        <h2>{t("settings.reading")}</h2>
        <label className="inline-field">
          <span>{t("settings.level")}</span>
          <select value={prefs.level} onChange={(e) => void setPrefs({ level: e.target.value as ReadingLevel })}>
            {(["source", "standard", "simple"] as const).map((l) => <option key={l} value={l}>{t(`level.${l}`)}</option>)}
          </select>
        </label>
        <SEG legend={t("settings.text_size")} value={prefs.textSize} options={([0, 1, 2, 3] as const).map((v) => ({ v, label: t(`settings.size.${v}`) }))} onChange={(v) => void setPrefs({ textSize: v })} />
        <SEG legend={t("settings.line_spacing")} value={prefs.lineSpacing ?? 1} options={([0, 1, 2] as const).map((v) => ({ v, label: t(`settings.line.${v}`) }))} onChange={(v) => void setPrefs({ lineSpacing: v })} />
        <SEG legend={t("settings.measure")} value={prefs.measure ?? 1} options={([0, 1, 2] as const).map((v) => ({ v, label: t(`settings.measure.${v}`) }))} onChange={(v) => void setPrefs({ measure: v })} />
        <label className="check"><input type="checkbox" checked={prefs.highContrast} onChange={(e) => void setPrefs({ highContrast: e.target.checked })} /><span>{t("settings.contrast")}</span></label>
        <label className="check"><input type="checkbox" checked={prefs.comfort} onChange={(e) => void setPrefs({ comfort: e.target.checked })} /><span>{t("settings.comfort")}</span></label>
        <p className="muted small">{t("settings.comfort_help")}</p>
        <label className="check"><input type="checkbox" checked={!!prefs.calm} onChange={(e) => void setPrefs({ calm: e.target.checked })} /><span>{t("settings.calm")}</span></label>
        <p className="muted small">{t("settings.calm_help")}</p>
        <label className="inline-field">
          <span>{t("settings.ladder")}</span>
          <select value={prefs.ladder} onChange={(e) => void setPrefs({ ladder: Number(e.target.value) as 0 | 1 | 2 | 3 })}>
            {[0, 1, 2, 3].map((l) => <option key={l} value={l}>{t("ladder.l", { n: l })}</option>)}
          </select>
        </label>
      </section>
      <section className="card comfort-preview" aria-labelledby="preview-h">
        <h2 id="preview-h">{t("settings.preview")}</h2>
        <div className="paras">
          <p lang={app.classRow?.language ?? "hi"}>{t("settings.preview_text")}</p>
        </div>
      </section>
      </div>
      )}

      {section === "study" && (
      <section className="card">
        <h2>{t("settings.review")}</h2>
        <p className="muted small">{t("settings.review_help")}</p>
        <SEG legend={t("settings.new_per_day")} value={prefs.srsNewPerDay ?? DEFAULT_NEW_PER_DAY} options={[5, 10, 20].map((v) => ({ v, label: String(v) }))} onChange={(v) => void setPrefs({ srsNewPerDay: v })} />
        <label className="check"><input type="checkbox" checked={!!prefs.srsShort} onChange={(e) => void setPrefs({ srsShort: e.target.checked })} /><span>{t("settings.srs_short")}</span></label>
        <p className="muted small">{t("settings.srs_short_help")}</p>
        <button type="button" className="btn" onClick={() => go("/review")}>{t("today.start")}</button>
      </section>
      )}

      {section === "language" && (
      <>
      <section className="card">
        <h2>{t("settings.audio")}</h2>
        <label className="inline-field">
          <span>{t("player.speed")}</span>
          <select value={prefs.speed} onChange={(e) => void setPrefs({ speed: Number(e.target.value) })}>
            {[0.75, 1, 1.25, 1.5].map((s) => <option key={s} value={s}>{s}×</option>)}
          </select>
        </label>
        {first && (
          <button type="button" className="btn ghost" onClick={() => go(chapterPath(first.chapterId, "voice"))}>
            {t("settings.voice_mode")}
          </button>
        )}
      </section>

      <section className="card">
        <h2>{t("settings.language")}</h2>
        <label className="inline-field">
          <span>{t("settings.ui_lang")}</span>
          <select value={app.profile.uiLang} onChange={(e) => void updateProfile({ uiLang: e.target.value as "en" | "hi" })}>
            <option value="en">English</option>
            <option value="hi" lang="hi">हिन्दी</option>
          </select>
        </label>
      </section>
      </>
      )}

      {section === "data" && (
      <>
      <section className="card">
        <h2>{t("settings.privacy")}</h2>
        <label className="check">
          <input type="checkbox" checked={app.profile.shareProgress} onChange={(e) => void updateProfile({ shareProgress: e.target.checked, sharePrompted: true })} />
          <span>{t("settings.share")}</span>
        </label>
        <p className="muted small">{t("settings.share_help")}</p>
        <p className="muted small">{t("settings.ask_consent")}</p>
        <button type="button" className="link-btn" onClick={() => go("/privacy")}>{t("nav.privacy")}</button>
      </section>

      <section className="card">
        <h2>{t("settings.backup")}</h2>
        <p className="muted small">{t("settings.backup_help")}</p>
        <input ref={backupInput} type="file" accept=".json,application/json" className="sr-only" tabIndex={-1} aria-label={t("settings.backup_load")} onChange={(e) => void loadBackup(e.target.files?.[0])} />
        <div className="row">
          <button type="button" className="btn ghost" onClick={() => void saveBackup()}>{t("settings.backup_save")}</button>
          <button type="button" className="btn ghost" onClick={() => backupInput.current?.click()}>{t("settings.backup_load")}</button>
        </div>
        {backupMsg && <p role="status" className="muted small">{backupMsg}</p>}
      </section>

      </>
      )}

      {section === "storage" && (
      <section className="card">
        <h2>{t("settings.storage")}</h2>
        {total && <p className="muted small">{t("settings.storage_total", { size: total })}</p>}
        <ul>
          {app.packs.map((p) => (
            <li key={p.chapterId} className="row between">
              <span lang={p.manifest.targetLanguage}>{p.manifest.title} — {formatBytes(used[`${p.chapterId}@${p.version}`] ?? 0)}</span>
              <button type="button" className="btn ghost" onClick={() => setConfirm(p.chapterId)}>{t("settings.delete")}</button>
            </li>
          ))}
          {app.packs.length === 0 && <li className="muted">{t("settings.no_chapters")}</li>}
        </ul>
      </section>
      )}

      {section === "data" && (
      <section className="card danger">
        <h2>{t("settings.erase_title")}</h2>
        <p>{t("settings.erase_help")}</p>
        <button type="button" className="btn danger-btn" onClick={() => setConfirm("erase")}>{t("settings.erase")}</button>
      </section>
      )}

      {confirm && (
        <Dialog title={confirm === "erase" ? t("settings.erase_title") : t("settings.delete_title")} onClose={() => setConfirm(null)}>
          <p>{confirm === "erase" ? t("settings.erase_confirm") : t("settings.delete_confirm")}</p>
          <div className="dialog-actions">
            <button
              type="button"
              className="btn danger-btn"
              onClick={async () => {
                if (confirm === "erase") {
                  await eraseEverything();
                  window.location.hash = "";
                  window.location.reload();
                } else {
                  await deleteChapter(confirm);
                  await db.outbox.clear().catch(() => undefined);
                  setConfirm(null);
                  app.say(t("settings.deleted"));
                }
              }}
            >
              {t("settings.confirm_yes")}
            </button>
            <button type="button" className="btn ghost" onClick={() => setConfirm(null)}>{t("consent.cancel")}</button>
          </div>
        </Dialog>
      )}
    </div>
  );
}

function AccountSection() {
  const app = useApp();
  const [saved, setSaved] = useState("");
  const [confirmOut, setConfirmOut] = useState(false);
  const account = app.profile.account;
  if (!account) return null;
  return (
    <>
      <section className="card" aria-labelledby="acc-h">
        <h2 id="acc-h">{t("settings.account")}</h2>
        <p><strong>{account.name}</strong></p>
        <p className="muted">{account.email}</p>
        {app.classes.length > 0 && <p className="muted small">{t("settings.account_classes", { names: app.classes.map((c) => c.name).join(", ") })}</p>}
        {confirmOut ? (
          <div role="group" aria-label={t("login.sign_out")}>
            <p>{t("settings.sign_out_help")}</p>
            <button type="button" className="btn" onClick={() => void app.signOut()}>{t("login.sign_out")}</button>{" "}
            <button type="button" className="btn ghost" onClick={() => setConfirmOut(false)}>{t("common.cancel")}</button>
          </div>
        ) : (
          <button type="button" className="btn ghost" onClick={() => setConfirmOut(true)}>{t("login.sign_out")}</button>
        )}
      </section>
      <section aria-labelledby="pw-h">
        <h2 id="pw-h">{t("settings.change_password")}</h2>
        {saved && <p role="status" className="notice-text">{saved}</p>}
        <NewPasswordForm askCurrent submitLabel={t("login.save")} onSubmit={async (current, password) => { setSaved(""); await app.setPassword(current, password); setSaved(t("settings.password_saved")); }} />
      </section>
      <DeleteAccount token={account.token} />
    </>
  );
}


/** Deleting the account for good (Play and DPDP want this inside the app). The password is asked again, then this phone is wiped too. */
function DeleteAccount({ token }: { token: string }) {
  const app = useApp();
  const [open, setOpen] = useState(false);
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const run = async () => {
    setBusy(true);
    setError("");
    try {
      await deleteAccount(token, password);
      await eraseEverything();
      window.location.hash = "";
      window.location.reload();
    } catch (e) {
      setError(e instanceof NetworkError || !app.online ? t("login.offline") : e instanceof AccountError ? (e.status === 422 ? t("settings.delete_account_wrong") : e.message) : t("login.failed"));
      setBusy(false);
    }
  };

  return (
    <section className="card danger" aria-labelledby="del-acc-h">
      <h2 id="del-acc-h">{t("settings.delete_account")}</h2>
      <p>{t("settings.delete_account_help")}</p>
      <button type="button" className="btn danger-btn" disabled={!app.online} onClick={() => { setOpen(true); setPassword(""); setError(""); }}>{t("settings.delete_account_button")}</button>
      {!app.online && <p className="muted small">{t("install.need_online")}</p>}
      {open && (
        <Dialog title={t("settings.delete_account")} onClose={() => !busy && setOpen(false)}>
          <form onSubmit={(e) => { e.preventDefault(); void run(); }}>
            <p>{t("settings.delete_account_confirm")}</p>
            <label htmlFor="da-pw">{t("login.password")}</label>
            <input id="da-pw" type="password" autoComplete="current-password" autoCapitalize="none" value={password} onChange={(e) => setPassword(e.target.value)} aria-invalid={error ? true : undefined} aria-describedby={error ? "da-err" : undefined} />
            {error && <p id="da-err" role="alert" className="error-text">{error}</p>}
            <div className="dialog-actions">
              <button type="submit" className="btn danger-btn" disabled={busy || !password}>{busy ? t("common.loading") : t("settings.delete_account_yes")}</button>
              <button type="button" className="btn ghost" disabled={busy} onClick={() => setOpen(false)}>{t("consent.cancel")}</button>
            </div>
          </form>
        </Dialog>
      )}
    </section>
  );
}
