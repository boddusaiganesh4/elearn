import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { db, updateProfile, type ClassRow, type PackRow, type Profile, readyPack } from "../db/db";
import { setLang, t, loadLang, getLang } from "../i18n";
import { phoneChange, tellPhone } from "../lib/deviceLanguage";
import { clearToken, saveToken, unlockToken, type PromptText, type Unlocked } from "../lib/biometric";
import { holdToken, tokenOf } from "./session";
import type { ClassChapter } from "../lib/types";
import { AccountError, changePassword, login, logout, myClasses, myHome, type Account } from "../api/account";
import { onceMore } from "../api/http";
import { refreshClass, syncAccountClasses } from "../sync/classes";
import { startKnown } from "../sync/known";
import { InstallError, installAudio, installPack, updateSize, type InstallErrorCode, type InstallProgress } from "../sync/install";
import { retryNow, syncNow } from "../sync/outbox";
import { reportDownloads } from "../sync/receipts";
import { useLive, useOnline } from "./hooks";
import { titleOf } from "../lib/library";

/** How long the app can sit in the background before it asks for the fingerprint again. */
const LOCK_AFTER_MS = 2 * 60 * 1000;

export interface UpdateInfo {
  version: number;
  bytes: number;
  changelog?: string;
}

interface AppCtx {
  profile: Profile;
  classRow?: ClassRow;
  packs: PackRow[];
  installing: PackRow[];
  online: boolean;
  updates: Record<string, UpdateInfo>;
  progress: Record<string, InstallProgress | "audio">;
  errors: Record<string, string>;
  unseenReplies: number;
  status: string;
  swWaiting: boolean;
  say: (message: string) => void;
  patchProfile: (patch: Partial<Profile>) => Promise<void>;
  /** Email and password sign-in; then the student's classes are installed. */
  signIn: (email: string, password: string) => Promise<void>;
  /** Finishes a sign-in the server already accepted (Google or Microsoft). */
  signInWith: (account: Account) => Promise<void>;
  /** Replaces a temporary password (or changes the password from Settings). */
  setPassword: (current: string, password: string) => Promise<void>;
  signOut: () => Promise<void>;
  /** Android app: true while the fingerprint screen is in front of everything. */
  locked: boolean;
  /** Shows the phone's fingerprint prompt; on success the app opens. */
  unlock: () => Promise<Unlocked>;
  /** Gives up on the fingerprint and goes to the email and password page. */
  leaveFingerprint: () => Promise<void>;
  /** Locks the session behind the phone's fingerprint. False if the person cancelled. */
  enableFingerprint: () => Promise<boolean>;
  disableFingerprint: () => Promise<void>;
  /** The session token, for calls that need it. */
  token: () => string;
  /** Whether the server has said which classes the student is in. Until then, "no class" on this phone may not be true. */
  classCheck: "asking" | "failed" | "known";
  /** Fetches the class list again (new classes from the teacher). */
  syncClasses: () => Promise<void>;
  switchClass: (code: string) => Promise<void>;
  classes: ClassRow[];
  /** classCode: the class the chapter is listed in, when it is not the active one. */
  install: (chapter: ClassChapter, classCode?: string, onProgress?: (p: InstallProgress) => void) => Promise<InstallOutcome>;
  downloadAudio: (chapterId: string, onProgress?: (p: InstallProgress) => void) => Promise<InstallOutcome>;
  checkUpdates: () => Promise<void>;
  applySw: () => void;
}

/** Empty when it worked; "busy" when the same chapter is already being downloaded. What went wrong is also shown in `errors`. */
export type InstallOutcome = "" | "busy" | InstallErrorCode;

const Ctx = createContext<AppCtx | null>(null);

export function useApp(): AppCtx {
  const v = useContext(Ctx);
  if (!v) throw new Error("AppProvider missing");
  return v;
}

const outcomeOf = (e: unknown): InstallOutcome => (e instanceof InstallError ? e.code : "network");

function messageFor(e: unknown, first = false): string {
  if (e instanceof InstallError) {
    if (e.code === "quota") return t("install.quota");
    if (e.code === "signin") return t("install.signin");
  }
  return t(first ? "install.failed_first" : "install.failed");
}

export function AppProvider({ initial, swWaiting, children }: { initial: Profile; swWaiting: boolean; children: ReactNode }) {
  const online = useOnline();
  const profile = useLive(() => db.profile.get(1) as Promise<Profile>, [], initial);
  const classRow = useLive(() => (profile.activeClassCode ? db.classes.get(profile.activeClassCode) : undefined), [profile.activeClassCode], undefined);
  const allPacks = useLive(() => db.packs.toArray(), [], [] as PackRow[]);
  const unseen = useLive(() => db.replies.filter((r) => !r.seen).count(), [], 0);
  const [updates, setUpdates] = useState<Record<string, UpdateInfo>>({});
  const [progress, setProgress] = useState<Record<string, InstallProgress | "audio">>({});
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [status, setStatus] = useState("");
  // Cleared first, so the same message said twice is shown and read out again.
  const say = useCallback((message: string) => {
    setStatus("");
    window.setTimeout(() => setStatus(message), 30);
  }, []);
  const classCode = profile.activeClassCode;
  const busy = useRef(new Set<string>());
  // Opened by the fingerprint (or a fresh password sign-in) since the app started or last locked.
  const [unlocked, setUnlocked] = useState(false);

  // Its words are fetched first; then everything that shows words is drawn again.
  const [shownLang, setShownLang] = useState(getLang);
  useEffect(() => {
    let live = true;
    void loadLang(profile.uiLang)
      .then(() => {
        if (!live) return;
        setLang(profile.uiLang);
        setShownLang(profile.uiLang);
      })
      .catch(() => undefined); // the words stay as they are, and are tried again at the next start
    return () => {
      live = false;
    };
  }, [profile.uiLang]);

  // A language picked in the phone's settings is picked here too, when the app starts and each time it comes back.
  const chosen = useRef(profile.uiLang);
  chosen.current = profile.uiLang;
  useEffect(() => {
    const look = () => {
      if (document.visibilityState !== "visible") return;
      void phoneChange(chosen.current).then((next) => next && updateProfile({ uiLang: next }));
    };
    look();
    document.addEventListener("visibilitychange", look);
    return () => document.removeEventListener("visibilitychange", look);
  }, []);

  // Every class on the phone is kept up to date, not only the one last used.
  const codes = useLive(async () => (await db.classes.toCollection().primaryKeys()).sort().join(), [], "");

  const checkUpdates = useCallback(async () => {
    const next: Record<string, UpdateInfo> = {};
    let checked = false;
    for (const code of codes.split(",").filter(Boolean)) {
      try {
        const { row } = await refreshClass(code);
        if (!row) continue;
        checked = true;
        const ready = await db.packs.where("status").equals("ready").toArray();
        for (const ch of row.index.chapters) {
          const have = ready.find((p) => p.chapterId === ch.chapterId);
          // A pack installed for another class with the same chapterId is not this class's chapter (registry layout v2).
          if (!have || (!have.imported && have.classCode !== code) || ch.version <= have.version) continue;
          let bytes = ch.clientBytes;
          try {
            bytes = await updateSize(ch);
          } catch {
            /* keep the class index estimate */
          }
          next[ch.chapterId] = { version: ch.version, bytes, changelog: ch.changelog };
        }
      } catch {
        /* offline: keep what we have */
      }
    }
    if (checked) setUpdates(next);
  }, [codes]);

  useEffect(() => {
    const all = codes.split(",").filter(Boolean);
    void checkUpdates();
    void (online ? retryNow().then(() => syncNow(all)) : syncNow(all));
  }, [codes, online, checkUpdates]);

  useEffect(() => {
    const all = codes.split(",").filter(Boolean);
    const visible = () => {
      if (document.visibilityState !== "visible") return;
      void checkUpdates();
      void retryNow().then(() => syncNow(all));
    };
    document.addEventListener("visibilitychange", visible);
    const timer = window.setInterval(() => void syncNow(all), 5 * 60 * 1000);
    return () => {
      document.removeEventListener("visibilitychange", visible);
      window.clearInterval(timer);
    };
  }, [codes, checkUpdates]);

  const setBusy = (id: string, value: InstallProgress | "audio" | null) =>
    setProgress((p) => {
      const n = { ...p };
      if (value === null) delete n[id];
      else n[id] = value;
      return n;
    });

  const install = useCallback(
    async (chapter: ClassChapter, from?: string, onProgress?: (p: InstallProgress) => void): Promise<InstallOutcome> => {
      const code = from ?? classCode;
      if (!code || busy.current.has(chapter.chapterId)) return "busy";
      busy.current.add(chapter.chapterId);
      setErrors((e) => ({ ...e, [chapter.chapterId]: "" }));
      void navigator.storage?.persist?.();
      setStatus(t("install.started", { title: titleOf(chapter) }));
      try {
        await installPack(code, chapter, {
          onProgress: (p) => {
            setBusy(chapter.chapterId, p);
            onProgress?.(p);
          },
        });
        setUpdates((u) => {
          const n = { ...u };
          delete n[chapter.chapterId];
          return n;
        });
        setStatus(t("install.done", { title: titleOf(chapter) }));
        return "";
      } catch (e) {
        const msg = messageFor(e, !(await readyPack(chapter.chapterId)));
        setErrors((er) => ({ ...er, [chapter.chapterId]: msg }));
        setStatus(msg);
        return outcomeOf(e);
      } finally {
        busy.current.delete(chapter.chapterId);
        setBusy(chapter.chapterId, null);
      }
    },
    [classCode],
  );

  const downloadAudio = useCallback(async (chapterId: string, onProgress?: (p: InstallProgress) => void): Promise<InstallOutcome> => {
    if (busy.current.has(chapterId)) return "busy";
    busy.current.add(chapterId);
    setBusy(chapterId, "audio");
    try {
      await installAudio(chapterId, { onProgress });
      setStatus(t("audio.installed"));
      return "";
    } catch (e) {
      const msg = messageFor(e);
      setErrors((er) => ({ ...er, [chapterId]: msg }));
      setStatus(msg);
      return outcomeOf(e);
    } finally {
      busy.current.delete(chapterId);
      setBusy(chapterId, null);
    }
  }, []);

  const classes = useLive(() => db.classes.toArray(), [], [] as ClassRow[]);

  const [classCheck, setClassCheck] = useState<AppCtx["classCheck"]>("asking");
  /** The first screen the teacher chose may have changed since the last sign-in. */
  const syncHome = useCallback(async (token: string) => {
    const home = await myHome(token).catch(() => undefined);
    await db.transaction("rw", db.profile, async () => {
      const now = (await db.profile.get(1))?.account;
      if (home && now && now.home !== home) await updateProfile({ account: { ...now, home } });
    });
  }, []);

  const syncClasses = useCallback(async () => {
    const account = (await db.profile.get(1))?.account;
    const token = tokenOf(account);
    // Locked behind the fingerprint: the token is not out yet, and an empty one must not look like an ended session.
    if (!account || account.mustChangePassword || !token) return;
    try {
      void syncHome(token);
      // A weak network must not look like "you are not in a class yet".
      const mine = await onceMore(() => myClasses(token));
      const kept = await syncAccountClasses(mine.map((c) => c.classCode), (await db.profile.get(1))?.activeClassCode);
      setClassCheck(kept.length < mine.length ? "failed" : "known");
      if (kept.length === mine.length) await startKnown();
    } catch (e) {
      // The session ended on the server (expired, password changed, account disabled): sign in again.
      if (e instanceof AccountError && e.status === 401) await updateProfile({ sessionExpired: true });
      else setClassCheck("failed");
    }
  }, []);

  /** Everything after the server has said yes: password sign-in and "Continue with Google / Microsoft" both end here. */
  const signInWith = useCallback(async (account: Account) => {
    const before = (await db.profile.get(1))?.account;
    // Another student on this phone: their classes are not this student's.
    if (before && before.userId !== account.userId) {
      await db.classes.clear();
      await updateProfile({ activeClassCode: undefined });
    }
    // A fresh password sign-in replaces any fingerprint-locked session; the offer to lock this one comes after.
    await clearToken();
    holdToken(account.token);
    setClassCheck("asking");
    await updateProfile({ account, sessionExpired: false, fingerprint: false });
    setUnlocked(true);
    await syncClasses();
  }, [syncClasses]);

  const signIn = useCallback(async (email: string, password: string) => signInWith(await login(email, password)), [signInWith]);

  const setPassword = useCallback(async (current: string, password: string) => {
    const account = (await db.profile.get(1))?.account;
    if (!account) return;
    await changePassword(tokenOf(account), current, password);
    await updateProfile({ account: { ...account, mustChangePassword: false } });
    await syncClasses();
  }, [syncClasses]);

  const signOut = useCallback(async () => {
    const account = (await db.profile.get(1))?.account;
    const token = tokenOf(account);
    if (token) void logout(token);
    await clearToken();
    holdToken("");
    await db.classes.clear();
    await updateProfile({ account: undefined, activeClassCode: undefined, sessionExpired: false, fingerprint: false });
    setUnlocked(false);
  }, []);

  const lockText = useCallback((): PromptText => ({ title: t("fp.prompt_title"), subtitle: t("fp.prompt_subtitle"), cancel: t("fp.prompt_cancel") }), []);

  const unlock = useCallback(async (): Promise<Unlocked> => {
    const result = await unlockToken(lockText());
    if (result.ok) {
      holdToken(result.token);
      setUnlocked(true);
      void syncClasses();
    }
    return result;
  }, [lockText, syncClasses]);

  const leaveFingerprint = useCallback(async () => {
    await clearToken();
    holdToken("");
    await updateProfile({ fingerprint: false, sessionExpired: true });
    setUnlocked(true);
  }, []);

  const enableFingerprint = useCallback(async () => {
    const account = (await db.profile.get(1))?.account;
    const token = tokenOf(account);
    if (!account || !token) return false;
    if (!(await saveToken(token, lockText()))) return false;
    // The token now lives only in the Keystore; the copy in IndexedDB is blanked.
    await updateProfile({ account: { ...account, token: "" }, fingerprint: true, fingerprintDeclined: false });
    holdToken(token);
    setUnlocked(true);
    return true;
  }, [lockText]);

  const disableFingerprint = useCallback(async () => {
    const account = (await db.profile.get(1))?.account;
    const token = tokenOf(account);
    await clearToken();
    await updateProfile({ account: account ? { ...account, token } : account, fingerprint: false, fingerprintDeclined: true });
  }, []);

  // Like a banking app: after a couple of minutes away, the fingerprint is asked for again.
  const profileRef = useRef(profile);
  profileRef.current = profile;
  useEffect(() => {
    let hiddenAt = 0;
    const onChange = () => {
      if (document.visibilityState === "hidden") {
        hiddenAt = Date.now();
      } else if (hiddenAt && Date.now() - hiddenAt > LOCK_AFTER_MS && profileRef.current.fingerprint) {
        holdToken("");
        setUnlocked(false);
      }
    };
    document.addEventListener("visibilitychange", onChange);
    return () => document.removeEventListener("visibilitychange", onChange);
  }, []);

  const switchClass = useCallback(async (code: string) => {
    await updateProfile({ activeClassCode: code });
  }, []);

  // Pick up classes the teacher added since last time, whenever the app opens or comes back online.
  useEffect(() => {
    if (online && profile.account && !profile.sessionExpired) void syncClasses();
  }, [online, profile.account?.userId, profile.account?.mustChangePassword, profile.sessionExpired, syncClasses]); // eslint-disable-line react-hooks/exhaustive-deps

  // A subject the teacher added shows when the student comes back to the app, not only after a restart.
  useEffect(() => {
    const visible = () => document.visibilityState === "visible" && void syncClasses();
    document.addEventListener("visibilitychange", visible);
    return () => document.removeEventListener("visibilitychange", visible);
  }, [syncClasses]);

  // Tell the teacher's website which chapters are on the phone: after a download, on opening, and on coming back online.
  const onPhone = allPacks.filter((p) => p.status === "ready" && !p.imported).map((p) => `${p.classCode}/${p.chapterId}@${p.version}`).join();
  useEffect(() => {
    const account = profile.account;
    const token = tokenOf(account);
    if (online && account && token && !profile.sessionExpired && !account.mustChangePassword) void reportDownloads(token, account.userId);
  }, [onPhone, online, unlocked, profile.account?.userId, profile.account?.mustChangePassword, profile.sessionExpired]); // eslint-disable-line react-hooks/exhaustive-deps

  const patchProfile = useCallback(async (patch: Partial<Profile>) => {
    await updateProfile(patch);
    if (patch.uiLang) await tellPhone(patch.uiLang);
  }, []);

  const value = useMemo<AppCtx>(
    () => ({
      profile,
      classRow,
      packs: allPacks.filter((p) => p.status === "ready"),
      installing: allPacks.filter((p) => p.status === "installing"),
      online,
      updates,
      progress,
      errors,
      unseenReplies: unseen,
      status,
      swWaiting,
      say,
      patchProfile,
      signIn,
      signInWith,
      setPassword,
      signOut,
      locked: !!profile.fingerprint && !!profile.account && !profile.sessionExpired && !unlocked,
      unlock,
      leaveFingerprint,
      enableFingerprint,
      disableFingerprint,
      token: () => tokenOf(profile.account),
      classCheck,
      syncClasses,
      switchClass,
      classes,
      install,
      downloadAudio,
      checkUpdates,
      applySw: () => {
        void navigator.serviceWorker?.getRegistration().then((r) => r?.waiting?.postMessage({ type: "SKIP_WAITING" }));
        window.setTimeout(() => window.location.reload(), 300);
      },
    }),
    [shownLang, profile, classRow, allPacks, online, updates, progress, errors, unseen, status, swWaiting, patchProfile, signIn, signInWith, setPassword, signOut, unlocked, unlock, leaveFingerprint, enableFingerprint, disableFingerprint, classCheck, syncClasses, switchClass, classes, install, downloadAudio, checkUpdates],
  );

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

