/** Everything one published chapter in a list can do: its download, update, audio and way in. */
import { useEffect, useState } from "react";
import { db, getJson, updateProgress, type ClassRow, type PackRow } from "../db/db";
import { addedLanguages, availableLanguages, readingLanguage, wantedLanguage } from "../lib/chapterLanguage";
import { packFor, titleOf } from "../lib/library";
import type { ClassChapter, Content, Manifest } from "../lib/types";
import { audioBytesFromManifest, fetchManifest, isAudioClip } from "../sync/install";
import { useApp } from "./app";
import { go, useLive } from "./hooks";
import { stepRoute, usePathState } from "./path";
import { chapterPath } from "./router";

function coreBytes(m: Manifest): number {
  return m.files.filter((f) => f.role === "client" && !isAudioClip(f.path)).reduce((n, f) => n + f.bytes, 0);
}

export function useChapterItem(row: ClassRow, chapter: ClassChapter) {
  const app = useApp();
  const pack: PackRow | undefined = packFor(app.packs, row.classCode, chapter.chapterId);
  const [sizes, setSizes] = useState<{ core: number; audio: number } | null>(null);
  const [text, setText] = useState<{ title: string; languages: string[]; own: string } | null>(null);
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

  // Which languages the chapter has, once it is on the phone.
  useEffect(() => {
    if (!pack) return;
    let live = true;
    void getJson<Content>(pack.chapterId, pack.version, "content.json").then((c) => {
      if (live && c) setText({ title: c.title.target, own: c.targetLanguage, languages: availableLanguages(c, addedLanguages(pack.manifest)) });
    });
    return () => {
      live = false;
    };
  }, [pack]);

  const prog = app.progress[chapter.chapterId];
  const own = text?.own ?? row.language;
  const wanted = wantedLanguage(progress?.language, app.profile.uiLang, own);
  const language = text ? readingLanguage(text.languages, wanted, own) : wanted;
  // The title is in the language the student wants, and in English when nobody has it in that language: not in the class
  // language merely because the text of the chapter opens in it. The downloaded chapter knows its class-language title.
  const listed = titleOf(chapter, wanted);
  const title = wanted === own && listed === chapter.title && text ? text.title : listed;
  const learn = () => go(chapterPath(chapter.chapterId));
  return {
    app,
    pack,
    progress,
    path,
    step,
    sizes,
    /** In the chosen language, else English. */
    title,
    titleLang: title === chapter.title ? "en" : wanted,
    languages: text?.languages ?? [],
    language,
    setLanguage: (next: string) => void updateProgress(chapter.chapterId, (p) => { p.language = next; }),
    prog,
    update: pack ? app.updates[chapter.chapterId] : undefined,
    installing: app.installing.find((p) => p.chapterId === chapter.chapterId),
    error: app.errors[chapter.chapterId],
    audioSize: pack ? pack.manifest.files.filter((f) => isAudioClip(f.path)).reduce((n, f) => n + f.bytes, 0) : 0,
    /** The teacher announced it, or it was downloaded: new until it is opened. */
    isNew: !progress?.opened && (!!pack || !!chapter.announce),
    lang: pack?.manifest.targetLanguage ?? row.language,
    learn,
    /** To the step the student is at, or the chapter's Learn page. */
    resume: () => (step && path ? go(stepRoute(chapter.chapterId, path, progress?.lastParagraph)) : learn()),
    install: () => void app.install(chapter, row.classCode),
  };
}

export type ChapterItem = ReturnType<typeof useChapterItem>;
