/** Puts the voice bubble in the app: what is in the student's classes, what is on the phone, the tutor and the teacher. */
import { useEffect, useRef } from "react";
import { useAudio } from "../audio/AudioProvider";
import { buildAskRequest } from "../api/tutor";
import { askIntent } from "../api/intent";
import { db, getFileBytes, getJson, readyPack, updateProfile, updateProgress } from "../db/db";
import { getLang, subjectName, t } from "../i18n";
import { addedLanguages, availableLanguages, inLanguage, languageFilePath, readingLanguage, type LanguageFile } from "../lib/chapterLanguage";
import { cleanQa } from "../lib/cleanIds";
import { packFor } from "../lib/library";
import { darkInFront } from "../lib/systemBars";
import type { Content, Glossary, Mindmap, Qa, Study } from "../lib/types";
import { addToDay } from "../state/activity";
import { useApp } from "../state/app";
import { sendQuestion } from "../state/questions";
import { syncNow } from "../sync/outbox";
import { answerQuestion } from "../tutor/answer";
import { buildIndex, stripMarkers, type SearchIndex } from "../tutor/search";
import { themeOf } from "../lib/look";
import { chaptersOf } from "./chapters";
import type { Host, VoiceChapter, VoiceSubject } from "./host";
import { hasLesson, hasLessonIn, loadListening } from "./lesson";
import { createScene, type Scene } from "./scene";

interface TutorText {
  /** The language of the answers, and the class language of the chapter. */
  lang: string;
  classLanguage: string;
  index: SearchIndex;
  ideas: string[];
}

/** The saved questions and answers, in the app language or English. A chapter that has neither gives none. */
async function tutorText(chapterId: string, appLanguage: string): Promise<TutorText | null> {
  const pack = await readyPack(chapterId);
  if (!pack) return null;
  const json = <T,>(path: string) => getJson<T>(chapterId, pack.version, path);
  const [content, glossary, study, mindmap, qa] = await Promise.all([json<Content>("content.json"), json<Glossary>("glossary.json"), json<Study>("study.json"), json<Mindmap>("mindmap.json"), json<Qa>("qa.json")]);
  if (!content || !glossary || !study || !mindmap || !qa) return null;
  const added = addedLanguages(pack.manifest);
  const code = readingLanguage(availableLanguages(content, added), appLanguage, content.targetLanguage);
  const file = added.includes(code) ? await json<LanguageFile>(languageFilePath(code)) : undefined;
  const read = inLanguage({ content, glossary, study, mindmap, qa }, code, file);
  const usable = code === appLanguage || code === "en";
  const answers = cleanQa(usable ? read.qa : { items: [] }, code);
  return { lang: code, classLanguage: content.targetLanguage, index: buildIndex(read.content, answers), ideas: answers.items.flatMap((i) => i.questions.slice(0, 1)).slice(0, 2) };
}

/** Answers are read aloud, so marks meant for the eye are taken out. */
const spoken = (text: string): string => stripMarkers(text).replace(/[*_#`]+/g, "").replace(/\s+/g, " ").trim();

declare global {
  interface Window {
    /** What the Android app asks when volume up is held (android/.../MainActivity.java). */
    elearnVoiceKey?: { free: () => boolean; open: () => void };
  }
}

/** Where the fingerprint sensor was on the unlock screen of Voice home. The big bubble grows out of it. */
let sensor: DOMRect | undefined;
export const keepSensor = (rect: DOMRect | undefined): void => {
  sensor = rect;
};

export function VoiceBubble({ settled }: { /** Nothing else is waiting for an answer (the fingerprint question). */ settled: boolean }) {
  const app = useApp();
  const audio = useAudio();
  const scene = useRef<Scene | null>(null);
  const now = useRef({ app, audio });
  now.current = { app, audio };
  const voiceHome = app.profile.account?.home === "voice";

  useEffect(() => {
    const state = () => now.current.app;
    const packOf = (s: VoiceSubject, c: VoiceChapter) => packFor(state().packs, s.id, c.id);
    const latest = (id: string) => state().packs.find((p) => p.chapterId === id);
    const chapterOf = (s: VoiceSubject, c: VoiceChapter) => state().classes.find((x) => x.classCode === s.id)?.index.chapters.find((x) => x.chapterId === c.id);
    const context = (s: VoiceSubject, c: VoiceChapter) => ({ classCode: s.id, chapterId: c.id, chapterVersion: packOf(s, c)?.version ?? chapterOf(s, c)?.version ?? 1 });
    const texts = new Map<string, Promise<TutorText | null>>();
    const textOf = (c: VoiceChapter) => {
      const key = `${c.id}@${latest(c.id)?.version}@${getLang()}`;
      const found = texts.get(key) ?? tutorText(c.id, getLang());
      texts.set(key, found);
      return found;
    };
    const host: Host = {
      subjects: () =>
        [...state().classes]
          .sort((a, b) => b.index.grade - a.index.grade || (a.index.section ?? "").localeCompare(b.index.section ?? "") || a.index.subject.localeCompare(b.index.subject))
          .map(({ classCode, name, index }) => ({
            id: classCode, name: subjectName(index.subject), also: subjectName(index.subject) === index.subject ? undefined : [index.subject], book: index.textbooks?.length === 1 ? index.textbooks[0].title : "", teacher: index.teacherName ?? "",
            group: index.section?.trim() ? t("class.title_section", { grade: index.grade, section: index.section.trim() }) : name, look: themeOf(index.subject).look, art: themeOf(index.subject).art, chapters: chaptersOf(index, state().packs),
          })),
      student: () => state().profile.account?.name ?? "",
      voiceHome: () => state().profile.account?.home === "voice",
      online: () => navigator.onLine,
      calm: () => !!state().profile.prefs.calm || !!window.matchMedia?.("(prefers-reduced-motion: reduce)").matches,
      contrast: () => state().profile.prefs.highContrast,
      textSize: () => state().profile.prefs.textSize,
      speed: () => state().profile.prefs.speed,
      setSpeed: (speed) => void updateProfile({ prefs: { speed } }),
      missing: (s, c) => {
        const pack = packOf(s, c), listed = chapterOf(s, c);
        // The copy on the phone may be from before the lesson was made, or before it was made in this language.
        const spoken = listed?.languages?.some((x) => x.language === getLang() && x.audioLesson);
        const behind = !!pack && !!listed && listed.version > pack.version && !!spoken && !hasLessonIn(pack.manifest, getLang()) && navigator.onLine;
        if (!pack || (listed?.audioLesson && !hasLesson(pack.manifest)) || behind) return "chapter";
        // Without the internet the phone's own voice reads the chapter instead.
        return hasLesson(pack.manifest) && !pack.audioReady && navigator.onLine ? "lesson" : "";
      },
      edition: (c) => {
        const pack = latest(c.id);
        return `${pack?.version}${pack?.audioReady ? "a" : ""}${state().profile.prefs.level}${getLang()}`;
      },
      load: (c) => loadListening(c.id, state().profile.prefs.level, getLang()),
      clip: getFileBytes,
      download: async (s, c, onProgress) => {
        const chapter = chapterOf(s, c);
        if (!chapter) return "network";
        const steps = (from: number, to: number) => (p: { doneFiles: number; totalFiles: number }) => onProgress(from + (to - from) * (p.doneFiles / Math.max(1, p.totalFiles)));
        if (host.missing(s, c) === "chapter") {
          const outcome = await state().install(chapter, s.id, steps(0, 0.3));
          if (outcome) return outcome === "busy" || outcome === "signin" ? outcome : outcome === "quota" ? "space" : "network";
        }
        const pack = await readyPack(c.id);
        if (pack && hasLesson(pack.manifest) && !pack.audioReady) {
          const outcome = await state().downloadAudio(c.id, steps(0.3, 1));
          if (outcome) return outcome === "busy" || outcome === "signin" ? outcome : outcome === "quota" ? "space" : "network";
        }
        onProgress(1);
        // The app hears about the new files a moment after they are stored.
        for (let i = 0; i < 40 && host.missing(s, c); i++) await new Promise((r) => window.setTimeout(r, 50));
        return "";
      },
      place: async (id) => (await db.progress.get(id))?.voicePlace,
      keepPlace: (id, place) =>
        void updateProgress(id, (p) => {
          if (place) p.voicePlace = place;
          else delete p.voicePlace;
        }),
      opened: (s, c) => {
        void updateProgress(c.id, (p) => {
          p.opened = true;
          p.lastOpenedAt = new Date().toISOString();
        });
        void syncNow(s.id); // the teacher's new replies
      },
      listened: (seconds) => void addToDay({ learn: seconds, listen: seconds }),
      ideas: async (c) => (await textOf(c))?.ideas ?? [],
      ask: async (s, c, question, before) => {
        const text = await textOf(c);
        if (!text) return { text: t("v.no_open"), unanswered: true };
        const { level } = state().profile.prefs;
        const request = buildAskRequest({ ...context(s, c), question, mode: "new_to_this", level, turns: before, answerLanguage: text.lang === text.classLanguage ? undefined : text.lang });
        const r = await answerQuestion({ question, index: text.index, online: navigator.onLine, request });
        if (r.kind === "stored") return { text: spoken(r.item.answer), saved: true, lang: text.lang };
        if (r.kind === "tutor") return { text: spoken(r.response.answer), unanswered: !r.response.grounded, next: r.response.followUps, lang: text.lang };
        return { text: t(r.reason === "offline" ? "v.offline_none" : r.reason === "busy" ? "v.busy" : "v.tutor_broken"), unanswered: true };
      },
      intent: (s, text) => askIntent(s.id, text),
      sendToTeacher: (s, c, text) => sendQuestion(context(s, c), { text }),
      unread: () => state().unseenReplies,
      reply: async () => {
        if (navigator.onLine) await Promise.race([syncNow(state().classes.map((c) => c.classCode)), new Promise((r) => window.setTimeout(r, 4000))]);
        const all = (await db.replies.toArray()).sort((a, b) => a.repliedAt.localeCompare(b.repliedAt));
        const fresh = all.filter((r) => !r.seen);
        const one = fresh[0] ?? all.at(-1);
        if (!one) return null;
        return { id: one.eventId, question: (await db.questions.get(one.eventId))?.text ?? "", text: one.text, fresh: !one.seen, more: Math.max(0, fresh.length - 1) };
      },
      heardReply: (id) => void db.replies.update(id, { seen: true }),
      quiet: () => now.current.audio.stop(),
      changed: darkInFront,
    };
    const made = (scene.current = createScene(host));
    window.elearnVoiceKey = {
      free: () => !now.current.audio.playing && !made.playing(),
      open: () => made.press(),
    };
    return () => {
      delete window.elearnVoiceKey;
      scene.current = null;
      made.destroy();
    };
  }, []);

  // The classes, the downloads, the settings or the language changed.
  useEffect(() => scene.current?.refresh(), [app.classes, app.packs.map((p) => `${p.chapterId}@${p.version}${p.audioReady}`).join(), app.profile.prefs, app.online, getLang()]); // eslint-disable-line react-hooks/exhaustive-deps

  // Voice home comes up once each time the app starts, is unlocked or is signed in to: this component is made anew then.
  const welcomed = useRef(false);
  useEffect(() => {
    if (!voiceHome || !settled || welcomed.current) return;
    // The question about the fingerprint may still be on its way.
    const timer = window.setTimeout(() => {
      if (document.querySelector('[role="dialog"][aria-labelledby]')) return;
      welcomed.current = true;
      scene.current?.home(true, sensor);
      sensor = undefined;
    }, sensor ? 0 : 700);
    return () => window.clearTimeout(timer);
  }, [voiceHome, settled]);

  return null;
}
