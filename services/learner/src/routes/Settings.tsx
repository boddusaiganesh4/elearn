import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import { Dialog } from "../components/Dialog";
import { Icon } from "../components/Icon";
import { db, deleteChapter, eraseEverything, storageUsed, updateProfile } from "../db/db";
import { t } from "../i18n";
import { biometricState, isNativeApp, type BiometricState } from "../lib/biometric";
import { formatBytes } from "../lib/crypto";
import type { ReadingLevel } from "../lib/types";
import { useApp } from "../state/app";
import { useMediaQuery } from "../state/hooks";
import { MainHead } from "../components/PageHead";
import { chapterPath, go, goBack, navigate, SETTINGS_SECTIONS, type SettingsSection } from "../state/router";
import { NewPasswordForm } from "./Login";
import { AccountError, deleteAccount } from "../api/account";
import { isDark, THEMES } from "../lib/theme";
import { NetworkError } from "../api/http";
import { DEFAULT_NEW_PER_DAY } from "../lib/srs";
import { exportProgress, importProgress } from "../state/reviews";
import { saveFile } from "../lib/saveFile";

/*
 * Settings follows the Android settings pattern: an overview list that shows each group with its current value, and one
 * page per group. On a phone the overview and a group page are two screens with a back arrow; from 840px wide they sit
 * side by side (list-detail). Switches, not tick boxes, for on/off choices.
 */

// ------------------------------------------------------------------ building blocks

function Group({ title, children, danger }: { title?: string; children: ReactNode; danger?: boolean }) {
  const id = useId();
  return (
    <section className={`pref-group${danger ? " danger" : ""}`} aria-labelledby={title ? id : undefined}>
      {title && <h2 id={id} className="pref-title">{title}</h2>}
      <div className="pref-card">{children}</div>
    </section>
  );
}

/** A text line inside a group card (an explanation, not a control). */
const Note = ({ children, id }: { children: ReactNode; id?: string }) => <p id={id} className="pref pref-note muted small">{children}</p>;

function Switch({ label, help, checked, onChange, disabled }: { label: string; help?: string; checked: boolean; onChange: (v: boolean) => void; disabled?: boolean }) {
  const id = useId();
  return (
    <div className="pref pref-switch">
      <label htmlFor={id} className="pref-label">{label}</label>
      {help && <p id={`${id}-h`} className="pref-help">{help}</p>}
      <input id={id} type="checkbox" role="switch" className="switch" checked={checked} disabled={disabled} onChange={(e) => onChange(e.target.checked)} aria-describedby={help ? `${id}-h` : undefined} />
    </div>
  );
}

function SelectRow({ label, value, onChange, children }: { label: string; value: string | number; onChange: (v: string) => void; children: ReactNode }) {
  const id = useId();
  return (
    <div className="pref">
      <label htmlFor={id} className="pref-label">{label}</label>
      <select id={id} value={value} onChange={(e) => onChange(e.target.value)}>{children}</select>
    </div>
  );
}

function SegRow<T extends number>({ legend, value, options, onChange }: { legend: string; value: T; options: { v: T; label: string }[]; onChange: (v: T) => void }) {
  return (
    <div className="pref pref-stack">
      <fieldset>
        <legend className="pref-label">{legend}</legend>
        <div className="seg">
          {options.map((o) => (
            <button key={o.v} type="button" className="seg-btn" aria-pressed={value === o.v} onClick={() => onChange(o.v)}>
              {o.label}
            </button>
          ))}
        </div>
      </fieldset>
    </div>
  );
}

function ActionRow({ label, help, icon, onClick, danger, disabled, chevron }: { label: string; help?: string; icon?: string; onClick: () => void; danger?: boolean; disabled?: boolean; chevron?: boolean }) {
  const id = useId();
  return (
    <button type="button" className={`pref action-row${danger ? " is-danger" : ""}`} disabled={disabled} onClick={onClick} aria-labelledby={`${id}-l`} aria-describedby={help ? `${id}-h` : undefined}>
      {icon && <span className="pref-icon" aria-hidden="true"><Icon name={icon} size={20} /></span>}
      <span className="pref-text">
        <span id={`${id}-l`} className="pref-label">{label}</span>
        {help && <span id={`${id}-h`} className="pref-sum">{help}</span>}
      </span>
      {chevron && <Icon name="chevron-right" size={18} />}
    </button>
  );
}

/** A row of the overview list: icon, title, the current value, and a chevron. */
function NavRow({ icon, title, summary, current, onClick }: { icon: string; title: string; summary?: string; current?: boolean; onClick: () => void }) {
  const id = useId();
  return (
    <button type="button" className="pref nav-row" aria-current={current ? "page" : undefined} aria-labelledby={`${id}-t`} aria-describedby={summary ? `${id}-s` : undefined} onClick={onClick}>
      <span className="pref-icon" data-tone={icon} aria-hidden="true"><Icon name={icon} size={20} /></span>
      <span className="pref-text">
        <span id={`${id}-t`} className="pref-label">{title}</span>
        {summary && <span id={`${id}-s`} className="pref-sum">{summary}</span>}
      </span>
      <Icon name="chevron-right" size={18} />
    </button>
  );
}

// ------------------------------------------------------------------ the page

type Confirm = "erase" | string | null;

export function Settings({ section }: { section?: SettingsSection }) {
  const app = useApp();
  const wide = useMediaQuery("(min-width: 840px)");
  const [used, setUsed] = useState<Record<string, number>>({});
  const [total, setTotal] = useState("");
  const [confirm, setConfirm] = useState<Confirm>(null);
  const packKey = app.packs.map((p) => `${p.chapterId}@${p.version}`).join();

  useEffect(() => {
    void storageUsed().then(setUsed);
    void navigator.storage?.estimate?.().then((e) => e.usage !== undefined && setTotal(formatBytes(e.usage)));
  }, [packKey]);

  const active = section ?? (wide ? "reading" : undefined);
  const overview = <Overview active={active} total={total} />;
  const page = active ? <SectionPage section={active} wide={wide} used={used} total={total} ask={setConfirm} /> : null;

  return (
    <div className={`settings pad${wide ? " settings-split" : ""}`}>
      {wide ? (
        <>
          <aside className="settings-list" aria-label={t("settings.sections")}>{overview}</aside>
          <div className="settings-detail">{page}</div>
        </>
      ) : (
        page ?? overview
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

// ------------------------------------------------------------------ overview

function Overview({ active, total }: { active?: SettingsSection; total: string }) {
  const app = useApp();
  const prefs = app.profile.prefs;
  const account = app.profile.account;
  const open = (s: SettingsSection) => navigate(`/settings/${s}`, { replace: !!active });
  const lang = app.profile.uiLang === "hi" ? "हिन्दी" : "English";
  const summary: Record<SettingsSection, string> = {
    account: account?.email ?? "",
    look: t(`settings.theme.${prefs.theme ?? "phone"}`),
    reading: t("settings.sum.reading", { level: t(`level.${prefs.level}`), size: t(`settings.size.${prefs.textSize}`) }),
    study: t("settings.sum.study", { n: prefs.srsNewPerDay ?? DEFAULT_NEW_PER_DAY }),
    language: t("settings.sum.language", { lang, speed: prefs.speed }),
    storage: app.packs.length ? t("settings.sum.storage", { n: app.packs.length, size: total || "…" }) : t("settings.sum.storage_none"),
    data: app.profile.shareProgress ? t("settings.sum.data_on") : t("settings.sum.data_off"),
    help: t("settings.sum.help"),
  };
  const icons: Record<SettingsSection, string> = { account: "user", look: isDark() ? "moon" : "sun", reading: "text", study: "flashcards", language: "globe", storage: "storage", data: "privacy", help: "help" };
  const row = (s: SettingsSection) => <NavRow key={s} icon={icons[s]} title={t(`settings.tab.${s}`)} summary={summary[s]} current={active === s} onClick={() => open(s)} />;

  return (
    <>
      <MainHead title={t("settings.title")} />
      {account && (
        <button type="button" className="profile-card" aria-label={t("settings.tab.account")} aria-current={active === "account" ? "page" : undefined} onClick={() => open("account")}>
          <span className="avatar" aria-hidden="true">{account.name.trim().charAt(0).toUpperCase() || "?"}</span>
          <span className="pref-text">
            <span className="profile-name">{account.name}</span>
            <span className="pref-sum">{account.email}</span>
            {app.classes.length > 0 && <span className="pref-sum">{app.classes.map((c) => c.name).join(", ")}</span>}
          </span>
          <Icon name="chevron-right" size={18} />
        </button>
      )}
      <div className="pref-group"><div className="pref-card">{(["look", "reading", "study", "language"] as const).map(row)}</div></div>
      <div className="pref-group"><div className="pref-card">{(["storage", "data", "help"] as const).map(row)}</div></div>
    </>
  );
}

// ------------------------------------------------------------------ one group's page

function SectionPage({ section, wide, used, total, ask }: { section: SettingsSection; wide: boolean; used: Record<string, number>; total: string; ask: (c: Confirm) => void }) {
  if (!SETTINGS_SECTIONS.includes(section)) return null;
  const title = t(`settings.tab.${section}`);
  return (
    <div className="settings-page">
      {wide ? (
        <h2 className="sub-title">{title}</h2>
      ) : (
        <header className="sub-head">
          <button type="button" className="icon-btn ghost" onClick={goBack} aria-label={t("settings.back")}><Icon name="back" /></button>
          <h1>{title}</h1>
        </header>
      )}
      {section === "account" && <AccountSection />}
      {section === "look" && <LookSection />}
      {section === "reading" && <ReadingSection />}
      {section === "study" && <StudySection />}
      {section === "language" && <LanguageSection />}
      {section === "storage" && <StorageSection used={used} total={total} ask={ask} />}
      {section === "data" && <DataSection ask={ask} />}
      {section === "help" && <HelpSection />}
    </div>
  );
}

/** Short answers, one open at a time. */
function HelpSection() {
  return (
    <div className="card help-list">
      {(["path", "bubble", "offline", "questions"] as const).map((id) => (
        <details key={id} name="help">
          <summary>{t(`help.${id}.q`)}</summary>
          <p>{t(`help.${id}.a`)}</p>
        </details>
      ))}
    </div>
  );
}

function usePrefs() {
  const app = useApp();
  const prefs = app.profile.prefs;
  return { app, prefs, setPrefs: (patch: Partial<typeof prefs>) => updateProfile({ prefs: { ...prefs, ...patch } }) };
}

/** Light, dark or as the phone; high contrast; and no movement. */
function LookSection() {
  const { prefs, setPrefs } = usePrefs();
  const now = prefs.theme ?? "phone";
  return (
    <>
      <div className="themes" role="group" aria-label={t("settings.tab.look")}>
        {THEMES.map((v) => (
          <button key={v} type="button" aria-pressed={now === v} onClick={() => void setPrefs({ theme: v })}>
            <span className={`mini-phone ${v}`} aria-hidden="true"><i /><em /><em /></span>
            {t(`settings.theme.${v}`)}
          </button>
        ))}
      </div>
      <Group title={t("settings.group.comfort")}>
        <Switch label={t("settings.contrast")} help={t("settings.contrast_help")} checked={prefs.highContrast} onChange={(v) => void setPrefs({ highContrast: v })} />
        <Switch label={t("settings.calm")} help={t("settings.calm_help")} checked={!!prefs.calm} onChange={(v) => void setPrefs({ calm: v })} />
      </Group>
    </>
  );
}

function ReadingSection() {
  const { app, prefs, setPrefs } = usePrefs();
  return (
    <>
      <section className="pref-preview" aria-labelledby="preview-h">
        <h2 id="preview-h" className="pref-title">{t("settings.preview")}</h2>
        <div className="paras">
          <p lang={app.classRow?.language ?? "hi"}>{t("settings.preview_text")}</p>
        </div>
      </section>
      <Group title={t("settings.group.text")}>
        <SelectRow label={t("settings.level")} value={prefs.level} onChange={(v) => void setPrefs({ level: v as ReadingLevel })}>
          {(["source", "standard", "simple"] as const).map((l) => <option key={l} value={l}>{t(`level.${l}`)}</option>)}
        </SelectRow>
        <SelectRow label={t("settings.chapter_lang")} value={prefs.chapterLanguage ?? "en"} onChange={(v) => void setPrefs({ chapterLanguage: v as "en" | "class" })}>
          <option value="en">{t("language.english")}</option>
          <option value="class">{t("language.class")}</option>
        </SelectRow>
        <SegRow legend={t("settings.text_size")} value={prefs.textSize} options={([0, 1, 2, 3] as const).map((v) => ({ v, label: t(`settings.size.${v}`) }))} onChange={(v) => void setPrefs({ textSize: v })} />
        <SegRow legend={t("settings.line_spacing")} value={prefs.lineSpacing ?? 1} options={([0, 1, 2] as const).map((v) => ({ v, label: t(`settings.line.${v}`) }))} onChange={(v) => void setPrefs({ lineSpacing: v })} />
        <SegRow legend={t("settings.measure")} value={prefs.measure ?? 1} options={([0, 1, 2] as const).map((v) => ({ v, label: t(`settings.measure.${v}`) }))} onChange={(v) => void setPrefs({ measure: v })} />
      </Group>
      <Group title={t("settings.group.comfort")}>
        <Switch label={t("settings.comfort")} help={t("settings.comfort_help")} checked={prefs.comfort} onChange={(v) => void setPrefs({ comfort: v })} />
      </Group>
      <Group title={t("settings.group.english")}>
        <SelectRow label={t("settings.ladder")} value={prefs.ladder} onChange={(v) => void setPrefs({ ladder: Number(v) as 0 | 1 | 2 | 3 })}>
          {[0, 1, 2, 3].map((l) => <option key={l} value={l}>{t("ladder.l", { n: l })}</option>)}
        </SelectRow>
      </Group>
    </>
  );
}

function StudySection() {
  const { prefs, setPrefs } = usePrefs();
  return (
    <>
      <Group title={t("settings.group.daily")}>
        <Note>{t("settings.review_help")}</Note>
        <SegRow legend={t("settings.new_per_day")} value={prefs.srsNewPerDay ?? DEFAULT_NEW_PER_DAY} options={[5, 10, 20].map((v) => ({ v, label: String(v) }))} onChange={(v) => void setPrefs({ srsNewPerDay: v })} />
        <Switch label={t("settings.srs_short")} help={t("settings.srs_short_help")} checked={!!prefs.srsShort} onChange={(v) => void setPrefs({ srsShort: v })} />
        <Switch label={t("settings.four")} help={t("settings.four_help")} checked={!!prefs.fourChoices} onChange={(v) => void setPrefs({ fourChoices: v })} />
        <Switch label={t("settings.haptics")} help={t("settings.haptics_help")} checked={prefs.haptics !== false} onChange={(v) => void setPrefs({ haptics: v })} />
      </Group>
      <Group>
        <ActionRow icon="today" label={t("today.start")} onClick={() => go("/review")} chevron />
      </Group>
    </>
  );
}

function LanguageSection() {
  const { app, prefs, setPrefs } = usePrefs();
  const first = app.packs[0];
  return (
    <>
      <Group title={t("settings.language")}>
        <SelectRow label={t("settings.ui_lang")} value={app.profile.uiLang} onChange={(v) => void updateProfile({ uiLang: v as "en" | "hi" })}>
          <option value="en">English</option>
          <option value="hi" lang="hi">हिन्दी</option>
        </SelectRow>
      </Group>
      <Group title={t("settings.audio")}>
        <SelectRow label={t("player.speed")} value={prefs.speed} onChange={(v) => void setPrefs({ speed: Number(v) })}>
          {[0.75, 1, 1.25, 1.5].map((s) => <option key={s} value={s}>{s}×</option>)}
        </SelectRow>
        {first && <ActionRow icon="voice" label={t("settings.voice_mode")} onClick={() => go(chapterPath(first.chapterId, "voice"))} chevron />}
      </Group>
    </>
  );
}

function StorageSection({ used, total, ask }: { used: Record<string, number>; total: string; ask: (c: Confirm) => void }) {
  const app = useApp();
  return (
    <>
      {total && (
        <div className="storage-hero">
          <span className="pref-icon" data-tone="storage" aria-hidden="true"><Icon name="storage" size={22} /></span>
          <p>{t("settings.storage_total", { size: total })}</p>
        </div>
      )}
      <Group title={t("settings.group.chapters")}>
        {app.packs.map((p) => (
          <div key={p.chapterId} className="pref">
            <span className="pref-text">
              <span className="pref-label" lang={p.manifest.targetLanguage}>{p.manifest.title}</span>
              <span className="pref-sum">{formatBytes(used[`${p.chapterId}@${p.version}`] ?? 0)}</span>
            </span>
            <button type="button" className="btn ghost small-btn" onClick={() => ask(p.chapterId)}>{t("settings.delete")}</button>
          </div>
        ))}
        {app.packs.length === 0 && <Note>{t("settings.no_chapters")}</Note>}
      </Group>
    </>
  );
}

function DataSection({ ask }: { ask: (c: Confirm) => void }) {
  const app = useApp();
  const backupInput = useRef<HTMLInputElement>(null);
  const [backupMsg, setBackupMsg] = useState("");

  const saveBackup = async () => {
    try {
      const r = await saveFile(await exportProgress(), `progress-${new Date().toISOString().slice(0, 10)}.json`);
      setBackupMsg(t(r === "shared" ? "settings.backup_shared" : r === "downloaded" ? "settings.backup_saved" : "share.cancelled"));
    } catch {
      setBackupMsg(t("share.failed"));
    }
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

  return (
    <>
      <Group title={t("settings.group.sharing")}>
        <Switch label={t("settings.share")} help={t("settings.share_help")} checked={app.profile.shareProgress} onChange={(v) => void updateProfile({ shareProgress: v, sharePrompted: true })} />
        <Note>{t("settings.ask_consent")}</Note>
      </Group>
      <Group title={t("settings.backup")}>
        <Note>{t("settings.backup_help")}</Note>
        <input ref={backupInput} type="file" accept=".json,application/json" className="sr-only" tabIndex={-1} aria-label={t("settings.backup_load")} onChange={(e) => void loadBackup(e.target.files?.[0])} />
        <ActionRow icon="download" label={t("settings.backup_save")} onClick={() => void saveBackup()} />
        <ActionRow icon="upload" label={t("settings.backup_load")} onClick={() => backupInput.current?.click()} />
        {backupMsg && <p role="status" className="pref pref-note muted small">{backupMsg}</p>}
      </Group>
      <Group title={t("settings.group.about")}>
        <ActionRow icon="privacy" label={t("nav.privacy")} onClick={() => go("/privacy")} chevron />
      </Group>
      <Group title={t("settings.erase_title")} danger>
        <Note>{t("settings.erase_help")}</Note>
        <ActionRow icon="trash" label={t("settings.erase")} onClick={() => ask("erase")} danger />
      </Group>
    </>
  );
}

// ------------------------------------------------------------------ account

function AccountSection() {
  const app = useApp();
  const [saved, setSaved] = useState("");
  const [confirmOut, setConfirmOut] = useState(false);
  const account = app.profile.account;
  if (!account) return null;
  return (
    <>
      <div className="profile-card static">
        <span className="avatar" aria-hidden="true">{account.name.trim().charAt(0).toUpperCase() || "?"}</span>
        <span className="pref-text">
          <span className="profile-name">{account.name}</span>
          <span className="pref-sum">{account.email}</span>
        </span>
      </div>
      <ClassCodes />
      <FingerprintSetting />
      <Group title={t("settings.change_password")}>
        {saved && <p role="status" className="pref pref-note notice-text">{saved}</p>}
        <NewPasswordForm askCurrent submitLabel={t("login.save")} onSubmit={async (current, password) => { setSaved(""); await app.setPassword(current, password); setSaved(t("settings.password_saved")); }} />
      </Group>
      <Group title={t("settings.group.session")}>
        {confirmOut ? (
          <div role="group" aria-label={t("login.sign_out")} className="pref pref-stack">
            <p>{t("settings.sign_out_help")}</p>
            <div className="row">
              <button type="button" className="btn" onClick={() => void app.signOut()}>{t("login.sign_out")}</button>
              <button type="button" className="btn ghost" onClick={() => setConfirmOut(false)}>{t("common.cancel")}</button>
            </div>
          </div>
        ) : (
          <ActionRow icon="logout" label={t("login.sign_out")} onClick={() => setConfirmOut(true)} />
        )}
      </Group>
      <DeleteAccount token={app.token()} />
    </>
  );
}

/** The classes a student is in, each with its code to copy. */
function ClassCodes() {
  const app = useApp();
  if (!app.classes.length) return null;
  const copy = (code: string) => void navigator.clipboard?.writeText(code).then(() => app.say(t("home.copied")), () => app.say(code));
  return (
    <Group title={t("home.my_classes")}>
      {app.classes.map((c) => (
        <div key={c.classCode} className="pref class-code">
          <span className="pref-text">
            <span className="pref-label">{c.name}</span>
            <span className="pref-sum">{t("home.code_pill", { code: c.classCode })}</span>
          </span>
          <button type="button" className="icon-btn ghost" onClick={() => copy(c.classCode)} aria-label={`${t("home.copy")} ${c.classCode}`}><Icon name="copy" size={20} /></button>
        </div>
      ))}
    </Group>
  );
}

/** Android app only: sign in with the phone's fingerprint instead of typing the password each time. */
function FingerprintSetting() {
  const app = useApp();
  const [state, setState] = useState<BiometricState>("unavailable");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const on = !!app.profile.fingerprint;
  useEffect(() => {
    if (isNativeApp()) void biometricState().then(setState);
  }, [on]);
  if (!isNativeApp()) return null;

  const toggle = async (next: boolean) => {
    setBusy(true);
    setMessage("");
    if (next) setMessage((await app.enableFingerprint()) ? t("fp.setting_on") : t("fp.enable_failed"));
    else {
      await app.disableFingerprint();
      setMessage(t("fp.setting_off"));
    }
    setBusy(false);
  };
  const help = state === "none_enrolled" && !on ? t("fp.none_enrolled") : state === "unavailable" && !on ? t("fp.unavailable") : t("fp.setting_help");

  return (
    <Group title={t("settings.group.sign_in")}>
      <Switch label={t("fp.setting_label")} help={help} checked={on} disabled={busy || (!on && state !== "ready")} onChange={(v) => void toggle(v)} />
      {message && <p role="status" className="pref pref-note notice-text">{message}</p>}
    </Group>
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
    <Group title={t("settings.delete_account")} danger>
      <Note>{t("settings.delete_account_help")}</Note>
      <ActionRow icon="trash" label={t("settings.delete_account_button")} danger disabled={!app.online} onClick={() => { setOpen(true); setPassword(""); setError(""); }} />
      {!app.online && <Note>{t("install.need_online")}</Note>}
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
    </Group>
  );
}
