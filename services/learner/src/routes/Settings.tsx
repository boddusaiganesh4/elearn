import { useEffect, useState } from "react";
import { Dialog } from "../components/Dialog";
import { db, deleteChapter, eraseEverything, storageUsed, updateProfile } from "../db/db";
import { t } from "../i18n";
import { formatBytes } from "../lib/crypto";
import type { ReadingLevel } from "../lib/types";
import { useApp } from "../state/app";
import { go } from "../state/hooks";

export function Settings() {
  const app = useApp();
  const prefs = app.profile.prefs;
  const [used, setUsed] = useState<Record<string, number>>({});
  const [confirm, setConfirm] = useState<"erase" | string | null>(null);
  const [total, setTotal] = useState("");
  const setPrefs = (patch: Partial<typeof prefs>) => updateProfile({ prefs: { ...prefs, ...patch } });
  const packKey = app.packs.map((p) => `${p.chapterId}@${p.version}`).join();

  useEffect(() => {
    void storageUsed().then(setUsed);
    void navigator.storage?.estimate?.().then((e) => e.usage !== undefined && setTotal(formatBytes(e.usage)));
  }, [packKey]);

  const first = app.packs[0];
  return (
    <div className="settings pad">
      <h1>{t("settings.title")}</h1>

      <section className="card">
        <h2>{t("settings.reading")}</h2>
        <label className="inline-field">
          <span>{t("settings.level")}</span>
          <select value={prefs.level} onChange={(e) => void setPrefs({ level: e.target.value as ReadingLevel })}>
            {(["source", "standard", "simple"] as const).map((l) => <option key={l} value={l}>{t(`level.${l}`)}</option>)}
          </select>
        </label>
        <fieldset>
          <legend>{t("settings.text_size")}</legend>
          <div className="seg">
            {([0, 1, 2, 3] as const).map((s) => (
              <button key={s} type="button" className="seg-btn" aria-pressed={prefs.textSize === s} onClick={() => void setPrefs({ textSize: s })}>
                {t(`settings.size.${s}`)}
              </button>
            ))}
          </div>
        </fieldset>
        <label className="check"><input type="checkbox" checked={prefs.highContrast} onChange={(e) => void setPrefs({ highContrast: e.target.checked })} /><span>{t("settings.contrast")}</span></label>
        <label className="check"><input type="checkbox" checked={prefs.comfort} onChange={(e) => void setPrefs({ comfort: e.target.checked })} /><span>{t("settings.comfort")}</span></label>
        <p className="muted small">{t("settings.comfort_help")}</p>
        <label className="inline-field">
          <span>{t("settings.ladder")}</span>
          <select value={prefs.ladder} onChange={(e) => void setPrefs({ ladder: Number(e.target.value) as 0 | 1 | 2 | 3 })}>
            {[0, 1, 2, 3].map((l) => <option key={l} value={l}>{t("ladder.l", { n: l })}</option>)}
          </select>
        </label>
      </section>

      <section className="card">
        <h2>{t("settings.audio")}</h2>
        <label className="inline-field">
          <span>{t("player.speed")}</span>
          <select value={prefs.speed} onChange={(e) => void setPrefs({ speed: Number(e.target.value) })}>
            {[0.75, 1, 1.25, 1.5].map((s) => <option key={s} value={s}>{s}×</option>)}
          </select>
        </label>
        {first && (
          <button type="button" className="btn ghost" onClick={() => go(`/chapter/${first.chapterId}?view=voice`)}>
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

      <section className="card danger">
        <h2>{t("settings.erase_title")}</h2>
        <p>{t("settings.erase_help")}</p>
        <button type="button" className="btn danger-btn" onClick={() => setConfirm("erase")}>{t("settings.erase")}</button>
      </section>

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
