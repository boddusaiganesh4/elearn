/** Everything one published chapter in a list can do: its download, update, audio, sharing and way in. */
import { useEffect, useState } from "react";
import { db, getJson, updateProgress, type ClassRow, type PackRow } from "../db/db";
import { chosenLanguage, hasEnglish, type ChapterLanguage } from "../lib/chapterLanguage";
import { t } from "../i18n";
import { packFor } from "../lib/library";
import { saveFile } from "../lib/saveFile";
import type { ClassChapter, Content, Manifest } from "../lib/types";
import { audioBytesFromManifest, exportPack, fetchManifest, isAudioClip } from "../sync/install";
import { useApp } from "./app";
import { go, useLive } from "./hooks";
import { stepRoute, usePathState } from "./path";
import { chapterPath } from "./router";

function coreBytes(m: Manifest): number {
  return m.files.filter((f) => f.role === "client" && !isAudioClip(f.path)).reduce((n, f) => n + f.bytes, 0);
}

async function shareFile(chapterId: string, version: number) {
  const bytes = await exportPack(chapterId);
  return saveFile(new Blob([bytes.slice().buffer as ArrayBuffer], { type: "application/zip" }), `${chapterId}-v${version}.zip`);
}

export function useChapterItem(row: ClassRow, chapter: ClassChapter) {
  const app = useApp();
  const pack: PackRow | undefined = packFor(app.packs, row.classCode, chapter.chapterId);
  const [sizes, setSizes] = useState<{ core: number; audio: number } | null>(null);
  const [text, setText] = useState<{ title: string; english: boolean }>({ title: "", english: false });
  const [msg, setMsg] = useState("");
  const progress = useLive(() => db.progress.get(chapter.chapterId), [chapter.chapterId], undefined);
  const path = usePathState(pack);
  const step = progress?.opened ? (path?.resume?.id ?? path?.next) : undefined;

  useEffect(() => {
    if (pack || !app.online) return;
    let live = true;
    fetchManifest(chapter)
      .then((m) => live && setSizes({ core: coreBytes(m), audio: audioBytesFromManifest(m) }))
      .catch(() => undefined);
    return () => {
      live = false;
    };
  }, [pack, chapter, app.online]);

  // The chapter's own title in the class language, shown under the English one once the chapter is on the phone,
  // unless the student reads this chapter in English.
  useEffect(() => {
    if (!pack) return;
    let live = true;
    void getJson<Content>(pack.chapterId, pack.version, "content.json").then((c) => live && c && setText({ title: c.title.target, english: hasEnglish(c) }));
    return () => {
      live = false;
    };
  }, [pack]);

  const prog = app.progress[chapter.chapterId];
  const language = text.english ? chosenLanguage(progress?.language, app.profile.prefs.chapterLanguage) : "class";
  const learn = () => go(chapterPath(chapter.chapterId));
  return {
    app,
    pack,
    progress,
    path,
    step,
    sizes,
    nativeTitle: text.english && language === "en" ? "" : text.title,
    hasEnglish: text.english,
    language,
    setLanguage: (next: ChapterLanguage) => void updateProgress(chapter.chapterId, (p) => { p.language = next; }),
    msg,
    prog,
    update: pack ? app.updates[chapter.chapterId] : undefined,
    installing: app.installing.find((p) => p.chapterId === chapter.chapterId),
    error: app.errors[chapter.chapterId],
    audioSize: pack ? pack.manifest.files.filter((f) => isAudioClip(f.path)).reduce((n, f) => n + f.bytes, 0) : 0,
    redistributable: pack?.manifest.license.redistributable ?? true,
    /** The teacher announced it, or it was downloaded: new until it is opened. */
    isNew: !progress?.opened && (!!pack || !!chapter.announce),
    lang: pack?.manifest.targetLanguage ?? row.language,
    learn,
    /** To the step the student is at, or the chapter's Learn page. */
    resume: () => (step && path ? go(stepRoute(chapter.chapterId, path, progress?.lastParagraph)) : learn()),
    install: () => void app.install(chapter, row.classCode),
    share: async () => {
      try {
        const r = await shareFile(chapter.chapterId, pack?.version ?? chapter.version);
        setMsg(t(r === "shared" ? "share.shared" : r === "downloaded" ? "share.downloaded" : "share.cancelled"));
      } catch {
        setMsg(t("share.failed"));
      }
    },
  };
}

export type ChapterItem = ReturnType<typeof useChapterItem>;
