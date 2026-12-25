/**
 * "You": who is signed in, and every setting. A list that shows each page with its current value, and one page per group.
 * On a phone these are two screens with a way back; from 840px wide they sit side by side.
 */
import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import { AccountError, deleteAccount } from "../api/account";
import { NetworkError } from "../api/http";
import { Avatar } from "../components/Avatar";
import { closeSheet, Dialog } from "../components/Dialog";
import { Icon } from "../components/Icon";
import { MainHead, PageBar } from "../components/PageHead";
import { Choice, Open, Pick, Row, Toggle, Tone } from "../components/Rows";
import { Thumb } from "../components/Scene";
import { deleteDownload, eraseEverything, eraseProgress, storageUsed, updateProfile } from "../db/db";
import { getLang, t } from "../i18n";
import { biometricState, isNativeApp, type BiometricState } from "../lib/biometric";
import { formatBytes } from "../lib/crypto";
import { chapterPlace, groupClasses, published } from "../lib/library";
import { chapterArt, lookStyle } from "../lib/look";
import { saveFile } from "../lib/saveFile";
import { DEFAULT_NEW_PER_DAY } from "../lib/srs";
import { isDark, THEMES } from "../lib/theme";
import { useApp } from "../state/app";
import { useMediaQuery } from "../state/hooks";
import { exportProgress, importProgress } from "../state/reviews";
import { go, navigate, type SettingsSection } from "../state/router";
import { countOf, groupName } from "./library";
import { NewPasswordForm } from "./Login";

function Group({ title, children }: { title: string; children: ReactNode }) {
  const id = useId();
  return (
    <section aria-labelledby={id}>
      <div className="head"><h2 id={id}>{title}</h2></div>
      <div className="list">{children}</div>
    </section>
  );
}

/** Asked before something is removed or left. The panel closes first, so the page is not pulled from under it. */
function Sure({ title, body, yes, no, danger = true, onYes, onClose }: { title: string; body: string; yes: string; no: string; danger?: boolean; onYes: () => void; onClose: () => void }) {
  return (
    <Dialog sheet title={title} onClose={onClose}>
      <p>{body}</p>
      <button type="button" className={`btn${danger ? " danger-btn" : ""}`} onClick={() => closeSheet(onClose, onYes)}>{yes}</button>
      <button type="button" className="btn ghost" onClick={() => closeSheet(onClose)}>{no}</button>
    </Dialog>
  );
}

function usePrefs() {
  const app = useApp();
  const prefs = app.profile.prefs;
  return { app, prefs, setPrefs: (patch: Partial<typeof prefs>) => void updateProfile({ prefs: { ...prefs, ...patch } }) };
}

/** "Class 6 – A and Science Club" */
function useClassNames(): string {
  const names = groupClasses(useApp().classes).map(groupName);
  return new Intl.ListFormat(getLang(), { type: "conjunction" }).format(names);
}

/** How much this app keeps on the phone, and each chapter's part of it. */
function useStorage() {
  const app = useApp();
  const [used, setUsed] = useState<Record<string, number>>({});
  const [all, setAll] = useState(0);
  const key = app.packs.map((p) => `${p.chapterId}@${p.version}`).join();
  useEffect(() => {
    void storageUsed().then(setUsed);
    void navigator.storage?.estimate?.().then((e) => setAll(e.usage ?? 0));
  }, [key]);
  const chapters = app.packs.map((pack) => ({ pack, bytes: used[`${pack.chapterId}@${pack.version}`] ?? 0 }));
  const sum = chapters.reduce((n, c) => n + c.bytes, 0);
  return { chapters, size: formatBytes(Math.max(all, sum)) };
}

export function Settings({ section }: { section?: SettingsSection }) {
  const wide = useMediaQuery("(min-width: 840px)");
  const active = section ?? (wide ? "look" : undefined);
  const page = active && (
    <>
      {wide ? <h2 className="sub-title">{t(`settings.tab.${active}`)}</h2> : <PageBar title={t(`settings.tab.${active}`)} back={t("settings.back")} />}
      <div className="you-page">{PAGES[active]()}</div>
    </>
  );
  if (!wide) return <div className="you pad">{page || <Overview />}</div>;
  return (
    <div className="you pad you-split">
      <aside aria-label={t("settings.sections")}><Overview active={active} /></aside>
      <div>{page}</div>
    </div>
  );
}

// ------------------------------------------------------------------ the list

function Overview({ active }: { active?: SettingsSection }) {
  const { app, prefs } = usePrefs();
  const { size } = useStorage();
  const classes = useClassNames();
  const account = app.profile.account;
  const open = (s: SettingsSection) => navigate(`/settings/${s}`, { replace: !!active });
  const row = (id: SettingsSection, icon: string, tone: number, sub: string) => (
    <Row key={id} icon={icon} tone={tone} title={t(`settings.tab.${id}`)} sub={sub} current={active === id} end={<Open />} onClick={() => open(id)} />
  );
  return (
    <div className="you-page">
      <MainHead title={t("settings.title")} />
      {account && (
        <button type="button" className="profile look" style={lookStyle("")} aria-current={active === "account" ? "page" : undefined} data-grow onClick={() => open("account")}>
          <Avatar name={account.name} />
          <span className="grow"><b>{account.name}</b><small>{classes || account.email}</small></span>
          <Icon name="chevron-right" size={24} />
        </button>
      )}
      <Group title={t("settings.group.pages")}>
        {row("look", isDark() ? "moon" : "sun", 1, t(`settings.theme.${prefs.theme ?? "phone"}`))}
        {row("reading", "text", 5, t("settings.sum.reading", { size: t(`settings.size.${prefs.textSize}`) }))}
        {row("study", "flashcards", 3, t("settings.sum.study", { n: prefs.srsNewPerDay ?? DEFAULT_NEW_PER_DAY }))}
        {row("language", "listen", 4, t("settings.sum.language", { lang: t(`language.${prefs.chapterLanguage === "class" ? "class" : "english"}`), speed: prefs.speed }))}
      </Group>
      <Group title={t("settings.group.phone")}>
        {row("storage", "phone", 2, app.packs.length ? t(app.packs.length === 1 ? "settings.sum.storage_one" : "settings.sum.storage", { n: app.packs.length, size }) : t("settings.sum.storage_none"))}
        {row("data", "privacy", 1, t("settings.sum.data"))}
        {row("help", "help", 5, t("settings.sum.help"))}
      </Group>
    </div>
  );
}

// ------------------------------------------------------------------ one group's page

const PAGES: Record<SettingsSection, () => ReactNode> = {
  look: () => <Look />,
  reading: () => <Reading />,
  study: () => <Study />,
  language: () => <Language />,
  storage: () => <Storage />,
  data: () => <Data />,
  account: () => <Account />,
  help: () => <Help />,
};

/** Light, dark or as the phone; high contrast; and no movement. */
function Look() {
  const { prefs, setPrefs } = usePrefs();
  return (
    <>
      <div className="themes" role="group" aria-label={t("settings.tab.look")}>
        {THEMES.map((v) => (
          <button key={v} type="button" aria-label={t(`settings.theme.${v}`)} aria-pressed={(prefs.theme ?? "phone") === v} onClick={() => setPrefs({ theme: v })}>
            <span className={`mini-phone ${v}`} aria-hidden="true"><i /><em /><em /></span>
            {t(v === "phone" ? "settings.theme.short" : `settings.theme.${v}`)}
          </button>
        ))}
      </div>
      <Group title={t("settings.group.comfort")}>
        <Toggle title={t("settings.contrast")} sub={t("settings.contrast_help")} on={prefs.highContrast} onChange={(highContrast) => setPrefs({ highContrast })} />
        <Toggle title={t("settings.calm")} sub={t("settings.calm_help")} on={!!prefs.calm} onChange={(calm) => setPrefs({ calm })} />
      </Group>
    </>
  );
}

const InList = ({ children }: { children: ReactNode }) => <div className="item">{children}</div>;

function Reading() {
  const { app, prefs, setPrefs } = usePrefs();
  const roomy = useMediaQuery("(min-width: 600px)");
  const hindi = prefs.chapterLanguage === "class" && app.classRow?.language === "hi";
  // The English text of a chapter that is read in the class language. Chapters in English have no use for it.
  const levels = prefs.chapterLanguage === "class" || prefs.level === "source" ? (["standard", "simple", "source"] as const) : (["standard", "simple"] as const);
  return (
    <>
      <section className="card preview" aria-label={t("settings.preview")}>
        <small>{t("settings.preview")}</small>
        <div className="paras"><p lang={hindi ? "hi" : "en"}>{t(hindi ? "settings.preview_text" : "settings.preview_en")}</p></div>
      </section>
      <Group title={t("settings.group.text")}>
        <InList><Choice title={t("settings.text_size")} value={prefs.textSize} options={([0, 1, 2, 3] as const).map((v) => [v, ["A−", "A", "A+", "A++"][v], t(`settings.size.${v}`)])} onChange={(textSize) => setPrefs({ textSize })} /></InList>
        <InList><Choice title={t("settings.line_spacing")} value={prefs.lineSpacing ?? 1} options={([0, 1, 2] as const).map((v) => [v, t(`settings.line.${v}`)])} onChange={(lineSpacing) => setPrefs({ lineSpacing })} /></InList>
        {roomy && <InList><Choice title={t("settings.measure")} value={prefs.measure ?? 1} options={([0, 1, 2] as const).map((v) => [v, t(`settings.measure.${v}`)])} onChange={(measure) => setPrefs({ measure })} /></InList>}
        <InList><Choice title={t("level.label")} value={prefs.level} options={levels.map((l) => [l, t(`level.${l}`)])} onChange={(level) => setPrefs({ level })} /></InList>
      </Group>
      <Group title={t("settings.group.help")}>
        <Toggle title={t("read.focus")} sub={t("read.focus_help")} on={!!prefs.focusRead} onChange={(focusRead) => setPrefs({ focusRead })} />
        <Toggle title={t("settings.comfort")} sub={t("settings.comfort_help")} on={prefs.comfort} onChange={(comfort) => setPrefs({ comfort })} />
        {app.classes.some((c) => c.language !== "en") && (
          <Pick title={t("tile.ladder")} value={prefs.ladder} options={([0, 1, 2, 3] as const).map((l) => [l, l ? t("ladder.l", { n: l }) : t("ladder.off")])} onChange={(ladder) => setPrefs({ ladder })} />
        )}
      </Group>
    </>
  );
}

function Study() {
  const { prefs, setPrefs } = usePrefs();
  return (
    <Group title={t("settings.group.daily")}>
      <InList><Choice title={t("settings.new_per_day")} value={prefs.srsNewPerDay ?? DEFAULT_NEW_PER_DAY} options={[5, 10, 20].map((v) => [v, String(v)])} onChange={(srsNewPerDay) => setPrefs({ srsNewPerDay })} /></InList>
      <Toggle title={t("settings.srs_short")} sub={t("settings.srs_short_help")} on={!!prefs.srsShort} onChange={(srsShort) => setPrefs({ srsShort })} />
      <Toggle title={t("settings.four")} sub={t("settings.four_help")} on={!!prefs.fourChoices} onChange={(fourChoices) => setPrefs({ fourChoices })} />
      <Toggle title={t("settings.haptics")} sub={t("settings.haptics_help")} on={prefs.haptics !== false} onChange={(haptics) => setPrefs({ haptics })} />
    </Group>
  );
}

function Language() {
  const { app, prefs, setPrefs } = usePrefs();
  return (
    <>
      <Group title={t("settings.language")}>
        <Pick title={t("language.title")} value={prefs.chapterLanguage ?? "en"} options={[["en", t("language.english")], ["class", t("language.class")]]} onChange={(chapterLanguage) => setPrefs({ chapterLanguage })} />
        <Pick title={t("settings.ui_lang")} value={app.profile.uiLang} options={[["en", "English"], ["hi", "हिन्दी"]]} onChange={(uiLang) => void updateProfile({ uiLang })} />
      </Group>
      <Group title={t("settings.audio")}>
        <Pick title={t("player.speed")} value={prefs.speed} options={[0.75, 1, 1.25, 1.5].map((s) => [s, `${s}×`])} onChange={(speed) => setPrefs({ speed })} />
      </Group>
    </>
  );
}

function Storage() {
  const app = useApp();
  const { chapters, size } = useStorage();
  const [remove, setRemove] = useState<string | null>(null);
  const places = published(app.classes);
  const rows = chapters.map(({ pack, bytes }) => {
    const id = pack.chapterId;
    const at = places.find((p) => p.chapter.chapterId === id);
    return { id, bytes, title: pack.manifest.title, lang: pack.manifest.targetLanguage, subject: at?.row.index.subject ?? "", place: at ? chapterPlace(at.row.index, id).number - 1 : 0 };
  });
  const least = Math.max(...rows.map((c) => c.bytes)) / 10;
  return (
    <>
      <section className="card storage">
        <p><b>{t("settings.used", { size })}</b> <small className="muted">{countOf(rows.length, "settings.count_one", "settings.count")}</small></p>
        {rows.length > 0 && <div className="split" aria-hidden="true">{rows.map((c) => <i key={c.id} className="look" style={{ ...lookStyle(c.subject), flexGrow: Math.max(c.bytes, least, 1) }} />)}</div>}
      </section>
      {rows.length === 0 ? <p className="muted">{t("settings.no_chapters")}</p> : (
        <Group title={t("settings.group.chapters")}>
          {rows.map((c) => (
            <div key={c.id} className="item">
              <Thumb subject={c.subject} name={chapterArt(c.subject, c.title, c.place)} />
              <span className="grow"><b lang={c.lang}>{c.title}</b><small>{t("settings.offline_size", { size: formatBytes(c.bytes) })}</small></span>
              <button type="button" className="icon-btn ghost" onClick={() => setRemove(c.id)} aria-label={t("settings.delete", { title: c.title })}><Icon name="trash" /></button>
            </div>
          ))}
        </Group>
      )}
      {remove && (
        <Sure title={t("menu.delete_title")} body={t("menu.delete_body")} yes={t("menu.delete")} no={t("settings.keep")} onClose={() => setRemove(null)} onYes={() => void deleteDownload(remove).then(() => app.say(t("settings.deleted")))} />
      )}
    </>
  );
}

function Data() {
  const app = useApp();
  const input = useRef<HTMLInputElement>(null);
  const [ask, setAsk] = useState<"wipe" | "erase" | null>(null);

  const save = async () => {
    try {
      const r = await saveFile(await exportProgress(), `progress-${new Date().toISOString().slice(0, 10)}.json`);
      app.say(t(r === "shared" ? "settings.backup_shared" : r === "downloaded" ? "settings.backup_saved" : "share.cancelled"));
    } catch {
      app.say(t("share.failed"));
    }
  };
  const load = async (file?: File) => {
    if (!file) return;
    try {
      const r = await importProgress(await file.text());
      app.say(t("settings.backup_loaded", { n: r.reviews, chapters: r.chapters }));
    } catch {
      app.say(t("settings.backup_failed"));
    }
    if (input.current) input.current.value = "";
  };

  return (
    <>
      <Group title={t("settings.group.privacy")}>
        <Row icon="privacy" title={t("nav.privacy")} sub={t("privacy.intro")} end={<Open />} onClick={() => go("/privacy")} />
      </Group>
      <p className="muted small">{t("settings.ask_consent")}</p>
      <Group title={t("settings.group.progress")}>
        <Row icon="download" tone={2} title={t("settings.backup_save")} sub={t("settings.backup_save_help")} end={<Open />} onClick={() => void save()} />
        <Row icon="upload" title={t("settings.backup_load")} sub={t("settings.backup_load_help")} end={<Open />} onClick={() => input.current?.click()} />
      </Group>
      <input ref={input} type="file" accept=".json,application/json" className="sr-only" tabIndex={-1} aria-hidden="true" onChange={(e) => void load(e.target.files?.[0])} />
      <Group title={t("settings.group.again")}>
        <Row icon="trash" tone={6} title={t("settings.wipe")} sub={t("settings.wipe_help")} end={<Open />} onClick={() => setAsk("wipe")} />
        <Row icon="phone" title={t("settings.erase")} sub={t("settings.erase_help")} danger end={<Open />} onClick={() => setAsk("erase")} />
      </Group>
      {ask === "wipe" && (
        <Sure title={t("settings.wipe_title")} body={t("settings.wipe_body")} yes={t("settings.erase_yes")} no={t("settings.keep")} onClose={() => setAsk(null)} onYes={() => void eraseProgress().then(() => app.say(t("settings.wiped")))} />
      )}
      {ask === "erase" && (
        <Sure title={t("settings.erase_title")} body={t("settings.erase_confirm")} yes={t("settings.erase_yes")} no={t("settings.keep")} onClose={() => setAsk(null)} onYes={() => void startAgain()} />
      )}
    </>
  );
}

/** Nothing is left on the phone; the app opens at the sign-in page. */
async function startAgain(): Promise<void> {
  await eraseEverything();
  window.location.hash = "";
  window.location.reload();
}

/** Short answers, one open at a time. */
function Help() {
  return (
    <Group title={t("settings.sum.help")}>
      {["path", "bubble", "offline", "questions"].map((id) => (
        <details key={id} name="help">
          <summary className="item"><b className="grow">{t(`help.${id}.q`)}</b><span className="turn"><Icon name="down" /></span></summary>
          <p>{t(`help.${id}.a`)}</p>
        </details>
      ))}
    </Group>
  );
}

// ------------------------------------------------------------------ account

function Account() {
  const app = useApp();
  const [sheet, setSheet] = useState<"password" | "out" | null>(null);
  const classes = useClassNames();
  const account = app.profile.account;
  if (!account) return null;
  const copy = (code: string) => void navigator.clipboard?.writeText(code).then(() => app.say(t("home.copied")), () => app.say(code));
  return (
    <>
      <section className="who-card">
        <Avatar name={account.name} />
        <b>{account.name}</b>
        <span className="muted">{classes}</span>
      </section>
      <Group title={t("settings.group.sign_in")}>
        <Row title={t("login.email")} end={<b className="value">{account.email}</b>} />
        <Row icon="key" title={t("settings.change_password")} end={<Open />} onClick={() => setSheet("password")} />
        <FingerprintSetting />
      </Group>
      {app.classes.length > 0 && (
        <Group title={t("settings.group.classes")}>
          {app.classes.map((c) => (
            <div key={c.classCode} className="item">
              <Tone icon="classes" />
              <span className="grow"><b>{c.name}</b><small>{t("home.code_pill", { code: c.classCode })}</small></span>
              <button type="button" className="icon-btn ghost" onClick={() => copy(c.classCode)} aria-label={`${t("home.copy")} ${c.classCode}`}><Icon name="copy" /></button>
            </div>
          ))}
        </Group>
      )}
      <button type="button" className="btn ghost" onClick={() => setSheet("out")}><Icon name="logout" /> {t("login.sign_out")}</button>
      <DeleteAccount token={app.token()} />
      {sheet === "password" && (
        <Dialog sheet title={t("settings.change_password")} onClose={() => setSheet(null)}>
          <NewPasswordForm askCurrent submitLabel={t("login.save")} onSubmit={async (current, password) => {
            await app.setPassword(current, password);
            closeSheet(() => setSheet(null), () => app.say(t("settings.password_saved")));
          }} />
        </Dialog>
      )}
      {sheet === "out" && (
        <Sure title={t("settings.sign_out_title")} body={t("settings.sign_out_help")} yes={t("login.sign_out")} no={t("common.cancel")} danger={false} onClose={() => setSheet(null)} onYes={() => void app.signOut()} />
      )}
    </>
  );
}

/** Android app only: open with the phone's fingerprint instead of typing the password each time. */
function FingerprintSetting() {
  const app = useApp();
  const [state, setState] = useState<BiometricState>("unavailable");
  const [busy, setBusy] = useState(false);
  const on = !!app.profile.fingerprint;
  useEffect(() => {
    if (isNativeApp()) void biometricState().then(setState);
  }, [on]);
  if (!isNativeApp()) return null;

  const change = async (next: boolean) => {
    setBusy(true);
    if (next) app.say(t((await app.enableFingerprint()) ? "fp.setting_on" : "fp.enable_failed"));
    else {
      await app.disableFingerprint();
      app.say(t("fp.setting_off"));
    }
    setBusy(false);
  };
  return <Toggle title={t("fp.setting_label")} sub={t(on || state === "ready" ? "fp.setting_help" : state === "none_enrolled" ? "fp.none_enrolled" : "fp.unavailable")} on={on} disabled={busy || (!on && state !== "ready")} onChange={(v) => void change(v)} />;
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
      await startAgain();
    } catch (e) {
      setError(e instanceof NetworkError || !app.online ? t("login.offline") : e instanceof AccountError ? (e.status === 422 ? t("settings.delete_account_wrong") : e.message) : t("login.failed"));
      setBusy(false);
    }
  };

  return (
    <>
      <div className="list">
        <Row icon="trash" danger title={t("settings.delete_account")} sub={t(app.online ? "settings.delete_account_sub" : "install.need_online")} disabled={!app.online} onClick={() => { setOpen(true); setPassword(""); setError(""); }} />
      </div>
      {open && (
        <Dialog low title={t("settings.delete_account")} onClose={() => !busy && setOpen(false)}>
          <form className="login-form" onSubmit={(e) => { e.preventDefault(); void run(); }}>
            <p>{t("settings.delete_account_help")}</p>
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
    </>
  );
}
