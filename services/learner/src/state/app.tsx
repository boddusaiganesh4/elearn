import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { db, updateProfile, type ClassRow, type PackRow, type Profile } from "../db/db";
import { setLang, t } from "../i18n";
import type { ClassChapter } from "../lib/types";
import { joinClass, refreshClass } from "../sync/classes";
import { InstallError, installAudio, installPack, updateSize, type InstallProgress } from "../sync/install";
import { syncNow } from "../sync/outbox";
import { useLive, useOnline } from "./hooks";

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
  join: (code: string) => Promise<void>;
  install: (chapter: ClassChapter) => Promise<void>;
  downloadAudio: (chapterId: string) => Promise<void>;
  checkUpdates: () => Promise<void>;
  applySw: () => void;
}

const Ctx = createContext<AppCtx | null>(null);

export function useApp(): AppCtx {
  const v = useContext(Ctx);
  if (!v) throw new Error("AppProvider missing");
  return v;
}

function messageFor(e: unknown): string {
  if (e instanceof InstallError) {
    if (e.code === "quota") return t("install.quota");
    if (e.code === "not_redistributable") return t("share.blocked");
    if (e.code === "already") return t("import.already");
  }
  return t("install.failed");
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
  const classCode = profile.activeClassCode;
  const busy = useRef(new Set<string>());

  useEffect(() => {
    setLang(profile.uiLang);
  }, [profile.uiLang]);

  const checkUpdates = useCallback(async () => {
    if (!classCode) return;
    try {
      const { row } = await refreshClass(classCode);
      if (!row) return;
      const next: Record<string, UpdateInfo> = {};
      const ready = await db.packs.where("status").equals("ready").toArray();
      for (const ch of row.index.chapters) {
        const have = ready.find((p) => p.chapterId === ch.chapterId);
        // A pack installed for another class with the same chapterId is not this class's chapter (registry layout v2).
        const foreign = !!have && !have.imported && have.classCode !== classCode;
        if (!have || (!foreign && ch.version <= have.version)) continue;
        let bytes = ch.clientBytes;
        try {
          bytes = await updateSize(ch);
        } catch {
          /* keep the class index estimate */
        }
        next[ch.chapterId] = { version: ch.version, bytes, changelog: ch.changelog };
      }
      setUpdates(next);
    } catch {
      /* offline: keep what we have */
    }
  }, [classCode]);

  useEffect(() => {
    void checkUpdates();
    void syncNow(classCode);
  }, [classCode, online, checkUpdates]);

  useEffect(() => {
    const visible = () => document.visibilityState === "visible" && void syncNow(classCode);
    document.addEventListener("visibilitychange", visible);
    const timer = window.setInterval(() => void syncNow(classCode), 5 * 60 * 1000);
    return () => {
      document.removeEventListener("visibilitychange", visible);
      window.clearInterval(timer);
    };
  }, [classCode]);

  const setBusy = (id: string, value: InstallProgress | "audio" | null) =>
    setProgress((p) => {
      const n = { ...p };
      if (value === null) delete n[id];
      else n[id] = value;
      return n;
    });

  const install = useCallback(
    async (chapter: ClassChapter) => {
      if (!classCode || busy.current.has(chapter.chapterId)) return;
      busy.current.add(chapter.chapterId);
      setErrors((e) => ({ ...e, [chapter.chapterId]: "" }));
      void navigator.storage?.persist?.();
      setStatus(t("install.started", { title: chapter.title }));
      try {
        await installPack(classCode, chapter, { onProgress: (p) => setBusy(chapter.chapterId, p) });
        setUpdates((u) => {
          const n = { ...u };
          delete n[chapter.chapterId];
          return n;
        });
        setStatus(t("install.done", { title: chapter.title }));
      } catch (e) {
        const msg = messageFor(e);
        setErrors((er) => ({ ...er, [chapter.chapterId]: msg }));
        setStatus(msg);
      } finally {
        busy.current.delete(chapter.chapterId);
        setBusy(chapter.chapterId, null);
      }
    },
    [classCode],
  );

  const downloadAudio = useCallback(async (chapterId: string) => {
    if (busy.current.has(chapterId)) return;
    busy.current.add(chapterId);
    setBusy(chapterId, "audio");
    try {
      await installAudio(chapterId);
      setStatus(t("audio.installed"));
    } catch (e) {
      const msg = messageFor(e);
      setErrors((er) => ({ ...er, [chapterId]: msg }));
      setStatus(msg);
    } finally {
      busy.current.delete(chapterId);
      setBusy(chapterId, null);
    }
  }, []);

  const join = useCallback(async (code: string) => {
    await joinClass(code);
  }, []);

  const patchProfile = useCallback(async (patch: Partial<Profile>) => {
    await updateProfile(patch);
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
      say: setStatus,
      patchProfile,
      join,
      install,
      downloadAudio,
      checkUpdates,
      applySw: () => {
        void navigator.serviceWorker?.getRegistration().then((r) => r?.waiting?.postMessage({ type: "SKIP_WAITING" }));
        window.setTimeout(() => window.location.reload(), 300);
      },
    }),
    [profile, classRow, allPacks, online, updates, progress, errors, unseen, status, swWaiting, patchProfile, join, install, downloadAudio, checkUpdates],
  );

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

