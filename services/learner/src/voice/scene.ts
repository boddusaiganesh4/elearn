/**
 * The voice bubble and its screens (VOICE-LEARNING-PLAN.md, mockups/js/voice.js): tap the bubble anywhere, swipe through
 * subjects and chapters, listen, and talk to the tutor. One scene throughout: an object floats on a sea, and the sea moves
 * with how loud the voice really is. It lives beside the app's own screens and is drawn by hand, because it moves with
 * every frame.
 */
import { PATHS } from "../components/Icon";
import { art } from "../lib/look";
import { voiceOpened } from "./back";
import { findPlace, parseCommand, plainWords, type Place as Found } from "./commands";
import { FACE, SPEAKER_COLOUR, SPEAKERS, type Speaker } from "./faces";
import type { Host, Missing, Place, VoiceChapter, VoiceSubject } from "./host";
import { byRules, isNo, isYes, tidyMessage, wantsChange } from "./intent";
import type { Line, Listening } from "./lesson";
import { guessLevels, measure as measureSound, RATE } from "./levels";
import { listenOnce, type Trouble } from "./listen";
import { SOUND } from "./sounds";
import { AppVoice, type SayOptions } from "./speak";
import { BACK, clamp, css, drawBubble, drawSea, FRONT, height, mix, rgb, SEA, spring, stepSprings, SURF, type Colours, type Moment } from "./water";

type Mode = "home" | "subjects" | "chapters" | "player" | "tutor";
type Mood = "idle" | "listening" | "thinking" | "speaking";
interface Timed extends Line {
  env: number[];
  /** Without the silence after it. */
  spoken: number;
  dur: number;
  from: number;
}

export interface Scene {
  /** The app's data or settings changed. */
  refresh: () => void;
  /** Voice home, with the welcome after the fingerprint. `from`: where the sensor was, which the bubble grows out of. */
  home: (welcome: boolean, from?: DOMRect) => void;
  /** Does what tapping the bubble does: for the held volume button of the Android app. */
  press: () => void;
  /** A lesson is playing, its short silences too. Not while it waits for the listener's answer. */
  playing: () => boolean;
  close: () => void;
  destroy: () => void;
}

const RANK: Record<Mode, number> = { home: 0, subjects: 1, chapters: 2, player: 3, tutor: 4 };
const SPEEDS = [0.75, 1, 1.25, 1.5];
const START = "Tap anywhere to start.";
const SOON = "Coming soon";
const MORE_TIME = 8;
const NOWHERE: VoiceSubject = { id: "", name: "", book: "", group: "", teacher: "", look: { sky: "#0b1636", alt: "#0b1636", sea: "#050b1e", light: "#8fc4ff", accent: "#ffd257" }, art: "book", chapters: [] };
const NOTHING: VoiceChapter = { id: "", n: 0, title: "", art: "book", soon: true };
const NIGHT: Colours = { sky: rgb("#0b1636"), sea: rgb("#050b1e"), light: rgb("#8fc4ff"), accent: rgb("#ffd257") };
/** Fixed bars at the bottom of the app that the bubble stays above, where a page has no place for it. */
const BARS = ".footbar, .dock, .ask-composer, .chat-composer, .practice-foot, .actionbar, .read-foot, .tool-foot";
/** Dropped this near to its place, the bubble goes back into it. */
const NEAR = 90;
const PLAY = ["M8 4.5 L14 8.4 L14 15.6 L8 19.5 Z M13.9 8.3 L19.5 12 L19.5 12 L13.9 15.7 Z", "M7 5 L10.5 5 L10.5 19 L7 19 Z M13.5 5 L17 5 L17 19 L13.5 19 Z"];
const MOODS: Record<Mood, string> = { idle: "Ready", listening: "Listening", thinking: "Thinking", speaking: "Speaking" };

const esc = (s: string): string => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const icon = (name: string, size: number): string => `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d="${PATHS[name]}"/></svg>`;
const count = (n: number, one: string): string => `${n} ${one}${n === 1 ? "" : "s"}`;
const spans = (text: string): string => text.split(/\s+/).map((w) => `<i>${esc(w)}</i>`).join(" ");
const chips = (list: string[]): string => `<div class="v-chips">${list.map((x, i) => `<button type="button" class="v-chip ${/^(Yes|Send it)/.test(x) ? "main" : ""}" style="animation-delay:${i * 45}ms" data-hear="${esc(x)}">${esc(x)}</button>`).join("")}</div>`;
const typeBox = (id: string): string => `<form class="v-type"><input id="${id}" aria-label="Type what you would say" placeholder="Or type it here" autocomplete="off" enterkeyhint="send"></form>`;
const sentence = (m: string): string => {
  const s = m.trim().replace(/\bi\b/g, "I");
  return s.charAt(0).toUpperCase() + s.slice(1) + (/[.?!]$/.test(s) ? "" : ".");
};
const remembered = <T,>(key: string): T | null => {
  try {
    return JSON.parse(localStorage.getItem(key) ?? "null") as T | null;
  } catch {
    return null;
  }
};
const remember = (key: string, value: unknown): void => {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    /* storage may be blocked */
  }
};

export function createScene(host: Host): Scene {
  const app = document.getElementById("root") as HTMLElement;
  const calm = () => host.calm();

  // ---------- the pieces on the page ----------
  const root = document.createElement("div");
  root.className = "voice-root";
  root.lang = "en";
  root.innerHTML = `<section class="voice" role="dialog" aria-modal="true" aria-label="Voice"><div class="v-sun"></div><canvas class="back"></canvas><div class="v-objs" aria-hidden="true"></div>
      <div class="v-duo" aria-hidden="true">${SPEAKERS.map((k) => `<div class="v-face" data-who="${k}" style="--who:${SPEAKER_COLOUR[k]}">${FACE[k]}</div>`).join("")}</div><canvas class="front"></canvas><div class="v-body"></div>
      <div class="v-ui"><div class="gap top"></div><div class="v-top"></div><div class="v-sky"></div><div class="v-panel"></div><div class="v-dock"></div><div class="gap bottom"></div></div>
      <div class="v-ear"></div><p class="v-live" role="status" aria-live="assertive"></p></section>
    <button type="button" class="vb"><canvas width="480" height="480"></canvas></button><i class="vb-ring"></i><div class="vb-label" aria-hidden="true"></div>`;
  document.body.append(root);
  const q = <E extends HTMLElement = HTMLElement>(s: string, el: ParentNode = root): E => el.querySelector(s) as E;
  const layer = q(".voice"), ui = q(".v-ui"), panel = q(".v-panel"), topBar = q(".v-top"), ear = q(".v-ear"), dock = q(".v-dock"), live = q(".v-live");
  const back = q<HTMLCanvasElement>(".back"), front = q<HTMLCanvasElement>(".front"), body = q(".v-body"), sun = q(".v-sun"), objects = q(".v-objs");
  const duoBox = q(".v-duo"), duo = [...duoBox.children] as HTMLElement[];
  const bubble = q<HTMLButtonElement>(".vb"), ring = q(".vb-ring"), label = q(".vb-label");
  const ink = bubble.firstElementChild as HTMLCanvasElement;
  let tipEl: HTMLElement | null = null;
  /** The screen, the bars of the phone, and the column everything stands in. `side`: a phone held sideways, with the picture left and the words right. */
  let W = 412, H = 900, sb = 0, nb = 0, big = 300, gapY = 0, gapSize = 120, side = false, colW = 412, colX = 0;
  const middle = () => colX + colW / 2;

  // ---------- state ----------
  let SUBJECTS = host.subjects();
  const V = {
    open: false, mode: "subjects" as Mode, sub: 0, c: 0, last: {} as Record<string, number>, ear: false, state: "idle" as Mood,
    dl: null as { id: string; p: number } | null, failed: null as { id: string; words: string } | null, resume: false, ask: null as { text: string; hit: Found } | null, deaf: "",
    home: remembered<{ side: "left" | "middle" | "right"; up: number }>("voice-bubble"),
  };
  const T = { you: "", ans: "", on: 0, note: null as { top: string; text: string } | null, chips: [] as string[], usual: [] as string[], saved: null as string[] | null, pending: null as { kind: "send" | "offer"; text: string } | { kind: "record" } | null, said: [] as { role: "learner" | "tutor"; text: string }[] };
  const sub = () => SUBJECTS[V.sub] ?? NOWHERE;
  const chap = () => sub().chapters[V.c] ?? NOTHING;
  const outer = () => RANK[V.mode] < 2; // home and subjects share one row of drawings
  const items = (): (VoiceSubject | VoiceChapter)[] => (outer() ? SUBJECTS : sub().chapters);
  const lastItem = () => Math.max(0, items().length - 1);
  const at = () => (outer() ? V.sub : V.c);
  const missing = (ch = chap()): Missing => host.missing(sub(), ch);
  const has = (o: object) => o as VoiceChapter;
  /** The chapter to start with: the first that can be heard. -1: they are all still coming. */
  const firstReady = (s = sub()) => s.chapters.findIndex((c) => !c.soon);
  const begin = () => (V.sub = Math.max(0, SUBJECTS.findIndex((s) => firstReady(s) >= 0)));
  begin();
  const soonWords = () => {
    const near = sub().chapters[firstReady()];
    return `${chap().title} is coming soon.${near ? ` You can listen to chapter ${near.n}, ${near.title}.` : ""}`;
  };
  let gone = false;
  let ticket = 0; // anything waiting is dropped when the student moves on
  const later = (fn: () => void, ms: number) => {
    const mine = ticket;
    window.setTimeout(() => mine === ticket && !gone && fn(), ms);
  };
  /** Runs `fn` with the answer, unless the student has moved on by then. */
  const wait = <R,>(job: Promise<R>, fn: (r: R) => void) => {
    const mine = ticket;
    void job.then((r) => mine === ticket && !gone && fn(r));
  };

  const sp = {
    pos: spring(0, 150, 21), open: spring(0, 90, 19), water: spring(560, 120, 19), x: spring(226, 210, 23), y: spring(800, 210, 23), size: spring(0, 240, 21), tutor: spring(0, 130, 20),
    duo: spring(0, 120, 18), core: spring(226, 70, 17), teacher: spring(0, 170, 17), student: spring(0, 170, 17),
  };
  const springs = Object.values(sp);

  // ---------- the app's own voice ----------
  const voice = new AppVoice((text) => {
    live.textContent = "";
    window.setTimeout(() => (live.textContent = text), 40);
  });
  const hush = () => voice.hush();
  const say = (text: string, options: SayOptions = {}) => {
    mood("speaking");
    voice.say(text, {
      ...options,
      onDone: () => {
        if (V.state === "speaking") mood("idle");
        options.onDone?.();
      },
    });
  };
  const mood = (s: Mood) => {
    V.state = s;
    if (!V.open) return;
    if (V.mode === "tutor") drawTop();
    const p = V.ear ? ear.querySelector(".v-state span") : null;
    if (p) p.textContent = s === "thinking" ? "One moment" : s === "listening" ? "Listening" : "Tap the bubble to speak";
    bubbleName();
  };

  // ---------- the chapter player ----------
  const rec = new Audio();
  rec.preload = "auto";
  /** A chapter has parts (the topics of its lesson, or one part) and plays one part at a time. `side` is the simpler explanation, heard in between. */
  const P = {
    key: "", ch: NOTHING, told: null as Listening | null, part: 0, side: null as { i: number } | null, lines: [] as Timed[], i: 0, playing: false, rate: host.speed(),
    began: 0, from: 0, clip: "", turn: 0, wait: null as { left: number; of: number; seen: number } | null, waitTimer: 0, whole: [] as number[], bars: null as number[] | null, total: 1, peek: null as number | null, loading: 0, first: true, counted: "",
  };
  const about = new Map<string, { minutes: number; lesson: boolean }>();
  const clips = new Map<string, string>();
  const levels = new Map<string, number[]>();
  const keyOf = (ch: VoiceChapter) => `${ch.id}@${host.edition(ch)}`;
  const loaded = () => !!chap().id && P.key === keyOf(chap()) && !!P.told;
  const lesson = () => loaded() && !!P.told?.lesson;
  const parts = () => P.told?.parts ?? [];

  const withLevels = (l: Timed, env: number[]) => {
    let end = env.length;
    while (end > 1 && env[end - 1] < 0.1) end--;
    l.spoken = end / RATE;
    l.env = l.pause ? [...env, ...(new Array(Math.round(l.pause * RATE)).fill(0) as number[])] : env;
  };
  const timed = (list: Line[]): Timed[] =>
    list.map((l) => {
      const t: Timed = { ...l, env: [], spoken: l.seconds, dur: l.seconds + l.pause, from: 0 };
      withLevels(t, (l.file && levels.get(l.file)) || guessLevels(l.text, l.seconds));
      return t;
    });
  const fill = (lines: Timed[], i: number) => {
    P.lines = lines;
    P.i = clamp(i, 0, Math.max(0, lines.length - 1));
    let t = 0;
    for (const l of lines) {
      l.from = t;
      t += l.dur;
    }
    P.total = t || 1;
    P.clip = "";
    level();
  };
  const level = () => {
    P.whole = P.lines.flatMap((l) => l.env);
    P.bars = null;
  };
  const endWait = () => {
    P.wait = null;
    clearInterval(P.waitTimer);
  };
  const fillPart = (n: number, i = 0) => {
    P.part = clamp(n, 0, Math.max(0, parts().length - 1));
    P.side = null;
    endWait();
    fill(timed(parts()[P.part]?.lines ?? []), i);
    void listenAhead(P.lines, P.key);
  };
  /** Measures how loud each recording of this part really is, one after another, while it plays. */
  const listenAhead = async (lines: Timed[], key: string) => {
    for (const l of lines) {
      if (!l.file || levels.has(l.file)) continue;
      const bytes = P.told && (await host.clip(P.told.chapterId, P.told.version, l.file));
      const env = bytes ? await measureSound(bytes) : null;
      if (P.key !== key || gone) return;
      if (!env) continue;
      levels.set(l.file, env);
      withLevels(l, env);
      if (P.lines === lines) level();
    }
  };
  const forget = () => {
    clips.forEach((url) => URL.revokeObjectURL(url));
    clips.clear();
    levels.clear();
    P.key = "";
    P.told = null;
    P.lines = [];
  };
  /** The load under way. Asked again for the same chapter, it is waited for, not started over (the screen waits on the first). */
  let opening: { key: string; job: Promise<boolean> } | null = null;
  const load = (): Promise<boolean> => {
    const ch = chap();
    const key = keyOf(ch);
    if (P.key === key && P.told) return Promise.resolve(true);
    if (opening?.key === key) return opening.job;
    const job = read(ch, key).finally(() => {
      if (opening?.job === job) opening = null;
    });
    opening = { key, job };
    return job;
  };
  /** Opens the chapter's lesson, where the student stopped last time. */
  const read = async (ch: VoiceChapter, key: string): Promise<boolean> => {
    const mine = ++P.loading;
    const [told, place] = await Promise.all([host.load(ch).catch(() => null), host.place(ch.id).catch(() => undefined)]);
    if (mine !== P.loading || gone) return false;
    forget();
    P.key = key;
    P.ch = ch;
    P.told = told?.parts.some((p) => p.lines.length) ? told : null;
    P.first = !place;
    if (P.told) fillPart(place?.part ?? 0, place?.i ?? 0);
    return !!P.told;
  };
  const urlOf = async (file: string): Promise<string | undefined> => {
    const have = clips.get(file);
    if (have || !P.told) return have;
    const key = P.key;
    const bytes = await host.clip(P.told.chapterId, P.told.version, file);
    if (!bytes || key !== P.key) return undefined;
    const url = clips.get(file) ?? URL.createObjectURL(new Blob([bytes], { type: "audio/ogg; codecs=opus" }));
    clips.set(file, url);
    return url;
  };
  const keep = (place: Place | undefined) => {
    P.first = !place;
    host.keepPlace(P.ch.id, place);
  };

  const inLine = (): number => {
    const l = P.lines[P.i];
    if (!l) return 0;
    if (P.wait) return l.dur - Math.min(l.pause, P.wait.left);
    if (l.file) return P.clip === l.file ? rec.currentTime : P.from;
    return P.playing ? Math.min(l.dur, ((performance.now() - P.began) / 1000) * P.rate) : 0;
  };
  const start = (i: number, from = 0) => {
    const l = P.lines[i];
    if (!l) return finished();
    const fresh = P.i !== i;
    const turn = ++P.turn;
    endWait();
    Object.assign(P, { i, playing: true, from, clip: "", began: performance.now() });
    if (!P.side) keep(P.part || i ? { part: P.part, i } : undefined);
    if (P.counted !== P.key) {
      P.counted = P.key;
      host.opened(sub(), P.ch);
    }
    rec.pause();
    hush();
    mood("speaking");
    // A recording that cannot be found or played is read by the phone's voice, so the chapter never stops in the middle.
    const readOut = () => {
      if (turn !== P.turn) return;
      P.clip = "";
      P.lines[i] = { ...l, file: undefined };
      P.began = performance.now();
      say(l.text, { rate: P.rate, who: l.who, story: true, onDone: () => turn === P.turn && P.playing && after() });
    };
    if (l.file) {
      const file = l.file;
      void urlOf(file).then((url) => {
        if (turn !== P.turn || !P.playing) return;
        if (!url) return readOut();
        rec.onerror = readOut;
        rec.src = url;
        rec.playbackRate = P.rate;
        if (from) rec.currentTime = from;
        P.clip = file;
        rec.play().catch((e: unknown) => {
          if (turn !== P.turn || !P.playing) return;
          if (e instanceof DOMException && e.name === "NotAllowedError") {
            P.playing = false;
            mood("idle");
            drawPlay();
          } else readOut();
        });
        const next = P.lines[i + 1]?.file;
        if (next) void urlOf(next);
      });
    } else readOut();
    drawCap(fresh);
    drawPlay();
    drawDock();
  };
  /** After a question the lesson waits, so the listener can answer. */
  const after = () => {
    const l = P.lines[P.i];
    if (!l?.pause) return start(P.i + 1);
    P.wait = { left: l.pause, of: l.pause, seen: performance.now() };
    // A timer and not the drawing counts this down, so a lesson goes on when the screen is off.
    clearInterval(P.waitTimer);
    P.waitTimer = window.setInterval(() => {
      const now = performance.now();
      if (!P.wait) return clearInterval(P.waitTimer);
      if (P.playing) P.wait.left -= ((now - P.wait.seen) / 1000) * P.rate;
      P.wait.seen = now;
      if (P.wait.left <= 0) start(P.i + 1);
    }, 100);
    mood("idle");
    SOUND.think();
    drawCap();
    drawPlay();
    drawDock();
  };
  const answerNow = () => {
    if (P.wait) start(P.i + 1);
  };
  const moreTime = () => {
    if (!P.wait) return;
    P.wait.left = P.wait.of = Math.max(0, P.wait.left) + MORE_TIME;
    SOUND.tick();
    if (!P.playing) resume();
  };
  const topic = (n: number) => {
    if (!lesson()) return;
    if (n < 0 || n >= parts().length) {
      SOUND.edge();
      if (!P.playing) say(`That is the ${n < 0 ? "first" : "last"} topic.`);
      return;
    }
    ticket++;
    pause();
    hush();
    fillPart(n);
    SOUND.page();
    drawTopic(true);
    drawCap(true);
    later(() => start(0), 260);
  };
  const sayAgain = () => {
    ticket++;
    hush();
    SOUND.tick();
    // A line that has only just begun is not the one they missed.
    start(P.wait || inLine() > 2.5 ? P.i : Math.max(0, P.i - 1));
  };
  const explain = () => {
    const other = parts()[P.part]?.again ?? [];
    if (!other.length) {
      const on = P.playing;
      SOUND.edge();
      pause();
      return say("There is nothing more to explain here.", { onDone: () => on && resume() });
    }
    const from = P.side ? P.side.i : P.i;
    ticket++;
    pause();
    hush();
    endWait();
    P.side = { i: from };
    fill(timed(other), 0);
    void listenAhead(P.lines, P.key);
    SOUND.page();
    drawTopic(true);
    drawCap(true);
    later(() => start(0), 260);
  };
  rec.addEventListener("ended", () => P.playing && P.clip && after());
  const pause = () => {
    if (!P.playing) return;
    P.playing = false;
    rec.pause();
    hush();
    mood("idle");
    drawPlay();
  };
  const resume = () => {
    const l = P.lines[P.i];
    if (!l) return;
    if (P.wait) {
      P.playing = true;
      P.wait.seen = performance.now();
      drawPlay();
      drawDock();
    } else if (l.file && P.clip === l.file && !rec.ended) {
      P.playing = true;
      hush();
      mood("speaking");
      rec.play().catch(() => undefined);
      drawPlay();
    } else start(P.i);
  };
  const toggle = () => {
    if (!P.lines.length) return;
    if (P.playing) {
      SOUND.shut();
      pause();
    } else resume();
  };
  const restart = () => {
    if (!P.lines.length) return;
    ticket++;
    pause();
    SOUND.page();
    fillPart(0);
    drawTopic(true);
    drawCap(true);
    say("From the start.", { onDone: () => start(0) });
  };
  const finished = () => {
    if (P.side) {
      // Back to the line they did not understand.
      const { i } = P.side;
      fillPart(P.part, i);
      SOUND.page();
      drawTopic(true);
      drawCap(true);
      return later(() => start(i), 420);
    }
    if (P.part < parts().length - 1) {
      fillPart(P.part + 1);
      drawTopic(true);
      drawCap(true);
      return later(() => P.playing && start(0), 700);
    }
    P.playing = false;
    keep(undefined);
    fillPart(0);
    drawTopic(true);
    drawCap(true);
    drawPlay();
    mood("idle");
    const next = sub().chapters[V.c + 1];
    const { title } = P.ch;
    SOUND.page();
    if (V.mode === "player") later(() => say(`That is the end of ${title}. ${next && !next.soon ? `Swipe right for ${next.title}, or double tap to hear it again.` : `${next ? "The next chapter is coming soon. " : ""}Double tap to hear it again.`}`), 420);
  };
  const seek = (f: number) => {
    const t = clamp(f, 0, 0.999) * P.total;
    const i = P.lines.findIndex((l) => t < l.from + l.dur);
    if (i >= 0) start(i, P.lines[i].file ? clamp(t - P.lines[i].from, 0, Math.max(0, P.lines[i].seconds - 0.1)) : 0);
  };
  const listening = window.setInterval(() => P.playing && V.open && host.listened(10), 10_000);

  // ---------- moving between places ----------
  const deck = () => (outer() ? "S" : `C${sub().id}`);
  const show = (mode: Mode, { s = V.sub, c, quiet, said }: { s?: number; c?: number; quiet?: boolean; said?: string } = {}) => {
    ticket++;
    pause();
    hush();
    deafen();
    if (RANK[mode] > 1 && !SUBJECTS[s]?.chapters.length) {
      // Nothing to go into: stay with the subjects and say so.
      if (V.mode !== "subjects") show("subjects", { s, quiet: true });
      SOUND.edge();
      return say(SUBJECTS[s] ? `There are no chapters in ${SUBJECTS[s].name} yet.` : "Your teacher has not added any subjects yet.");
    }
    if (RANK[mode] > 1 && mode !== "chapters") {
      const to = SUBJECTS[s], n = c ?? V.last[to.id] ?? firstReady(to);
      if (to.chapters[n]?.soon !== false) return show("chapters", { s, c: Math.max(0, n) });
    }
    Object.assign(V, { ear: false, ask: null, deaf: "" });
    drawEar();
    const was = V.open ? deck() : null;
    const deeper = RANK[mode] > RANK[V.mode];
    V.sub = clamp(s, 0, Math.max(0, SUBJECTS.length - 1));
    V.c = clamp(c ?? V.last[sub().id] ?? firstReady(), 0, Math.max(0, sub().chapters.length - 1));
    V.mode = mode;
    if (mode === "player" || mode === "tutor") V.last[sub().id] = V.c;
    if (deck() !== was) {
      Object.assign(sp.pos, { v: at(), to: at(), s: 0 });
      drawObjects(was, deeper);
    } else sp.pos.to = at();
    sp.tutor.to = mode === "tutor" || mode === "home" ? 1 : 0;
    if (!V.open) opened();
    mood("idle");
    paint(true);
    takeFocus();
    if (mode === "player") openChapter();
    if (quiet) return;
    SOUND.page();
    later(() => announce(true, said), 380);
  };
  /** Shows the player as soon as the chapter has been read from the phone's storage. */
  const openChapter = () => {
    if (missing()) return;
    const ch = chap();
    void load().then(() => V.open && V.mode === "player" && chap().id === ch.id && paint());
  };
  const announce = (arrived: boolean, said = ""): void => {
    if (V.mode === "home") {
      const n = host.unread();
      // One reminder, then quiet.
      return say(`${said || "Home. "}${n ? `You have ${n === 1 ? "a new reply" : `${n} new replies`} from your teacher. ` : ""}${START}`, { onDone: () => later(() => say(START), 9000) });
    }
    if (V.mode === "subjects") {
      if (!SUBJECTS.length) return say("Your teacher has not added any subjects yet.");
      return say(`${arrived ? "Subjects. " : ""}${sub().name}, ${V.sub + 1} of ${SUBJECTS.length}.${firstReady() < 0 ? " Coming soon." : ""}`);
    }
    if (V.mode === "chapters") return say(`${arrived ? `${sub().name}. ` : ""}Chapter ${chap().n}. ${chap().title}${arrived ? `, ${V.c + 1} of ${sub().chapters.length}` : ""}.${chap().soon ? " Coming soon." : missing() === "chapter" ? " Not downloaded." : ""}`);
    if (V.mode !== "player") return;
    if (missing()) return say(`${missing() === "lesson" ? "The audio lesson of " : ""}${chap().title} is not downloaded. Tap to download it.`);
    wait(load(), (ok) => {
      if (!ok) return say(`${chap().title} could not be opened. Open the full app and download it again.`);
      if (P.told?.lesson && P.first && !said) {
        SOUND.tune(); // the lesson says its own title
        return later(() => start(0), 900);
      }
      const where = P.told?.lesson && P.part ? ` ${parts()[P.part].title}.` : "";
      say(said || `${P.first ? "Playing" : "Carrying on with"} ${chap().title}.${where}`, { onDone: () => start(P.i) });
    });
  };
  const move = (d: number, on = P.playing) => {
    const n = at() + d;
    ticket++;
    if (V.mode === "player" && sub().chapters[n]?.soon) {
      // Stay with this chapter, and go on with it.
      SOUND.edge();
      sp.pos.to = at();
      pause();
      return say(`${sub().chapters[n].title} is coming soon.`, { onDone: () => on && resume() });
    }
    if (n < 0 || n >= items().length) {
      SOUND.edge();
      sp.pos.to = at();
      sp.pos.s += d * 1.6;
      if (V.mode === "player" && P.playing) return;
      return say(`That is the ${d > 0 ? "last" : "first"} ${V.mode === "subjects" ? "subject" : "chapter"}.`);
    }
    sp.pos.to = n;
    if (V.mode === "player") {
      pause();
      V.c = V.last[sub().id] = n;
      SOUND.page();
      paint();
      openChapter();
      return later(() => announce(true), 420);
    }
    if (V.mode === "subjects") V.sub = n;
    else V.c = n;
    SOUND.tick();
    hush();
    paint();
    later(() => announce(false), 140);
  };
  const enter = () => {
    if (V.mode === "subjects") show("chapters");
    else if (V.mode === "chapters") {
      if (!chap().soon) {
        // A button that says Download downloads: not a second Download button on the next screen.
        const need = !!missing();
        show("player", { c: V.c, quiet: need });
        return void (need && download());
      }
      ticket++;
      SOUND.edge();
      say(soonWords());
    } else if (missing()) download();
    else toggle();
  };
  const download = () => {
    if (V.dl) return say("It is still downloading.");
    const s = sub(), ch = chap();
    /** Said, and written where the chapter's name is, for the student who is looking. */
    const failed = (words: string) => {
      V.failed = { id: ch.id, words };
      paint();
      say(words);
    };
    if (!host.online()) return failed("You need the internet to download this chapter.");
    V.failed = null;
    const dl = (V.dl = { id: ch.id, p: 0 });
    const here = () => V.open && V.mode === "player" && chap().id === ch.id;
    SOUND.page();
    say("Downloading.");
    paint();
    void host.download(s, ch, (p) => {
      dl.p = clamp(p, dl.p, 1);
      const el = here() ? panel.querySelector(".v-title p") : null;
      if (el) el.textContent = `Downloading, ${Math.round(dl.p * 100)}%`;
    }).then((trouble) => {
      if (gone) return;
      V.dl = null;
      if (!V.open) return;
      if (!trouble) SOUND.sent();
      if (!here()) return paint();
      paint(true);
      if (!trouble) {
        openChapter();
        return later(() => announce(true), 500);
      }
      SOUND.edge();
      failed({ space: "There is not enough space on this phone for this chapter.", signin: "Sign in again to download this chapter.", busy: "This chapter is already downloading.", network: "The download did not finish. Tap to try again." }[trouble]);
    });
  };
  const goBack = () => {
    if (V.ear) return cancelEar();
    if (V.mode === "home") return SOUND.edge();
    if (V.mode === "tutor") return leaveTutor();
    if (V.mode === "player") return show("chapters", { c: V.c });
    if (V.mode === "chapters") return show("subjects");
    leave();
  };
  /** The normal screens, said or tapped: for a parent or teacher who is helping, or when speaking does not work. */
  const openFullApp = () => {
    close({ talking: true });
    say("Opening the full app. Tap the bubble to come back.");
  };
  /** For a student with Voice home, leaving goes to the big bubble; for everyone else, back to the app. */
  const leave = () => (host.voiceHome() ? show("home") : close());
  let before: Element | null = null;
  const opened = () => {
    before = document.activeElement;
    V.open = true;
    layer.classList.add("on");
    root.classList.add("on");
    app.inert = true;
    host.quiet();
    tip(false);
    sp.open.to = 1;
    voiceOpened(goBack);
    host.changed(true);
    wake();
  };
  const close = ({ now = false, talking = false } = {}) => {
    if (!V.open) return;
    ticket++;
    pause();
    deafen();
    if (!talking) hush();
    V.open = V.ear = false;
    V.state = talking ? "speaking" : "idle";
    drawEar();
    app.inert = false;
    root.classList.remove("on");
    sp.open.to = 0;
    bubbleName();
    voiceOpened(null);
    host.changed(false);
    if (now) {
      sp.open.v = 0;
      layer.classList.remove("on");
    } else SOUND.shut();
    if (before instanceof HTMLElement && before.isConnected && before !== document.body) before.focus({ preventScroll: true });
    else bubble.focus({ preventScroll: true });
    wake();
  };
  /** New screens replace the button that was pressed; the focus goes to the main button of the new one. */
  const takeFocus = () => {
    const now = document.activeElement;
    if (V.open && !V.ear && !(now && layer.contains(now)) && now !== bubble) (V.mode === "home" ? bubble : (panel.querySelector<HTMLElement>(".v-go, .v-play") ?? bubble)).focus({ preventScroll: true });
  };

  // ---------- what is on the screen ----------
  const ico = (name: string, act: string, says: string, cls = "v-ico", more = "") => `<button type="button" class="${cls}" data-v="${act}" aria-label="${says}" ${more}>${icon(name, 26)}</button>`;
  const skip = (act: string, name: string, d: string) => `<button type="button" class="v-side quiet" data-v="${act}" aria-label="${name}"><svg width="30" height="30" viewBox="0 0 24 24" fill="currentColor" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${d}"/></svg></button>`;
  const drawTop = () => {
    if (V.mode === "home") {
      delete topBar.dataset.is; // or the buttons would not come back after this screen
      topBar.innerHTML = `<p><span class="v-brand">${document.querySelector(".brand-mark")?.outerHTML ?? ""} eLearn</span></p><button type="button" class="v-full" data-v="fullApp">Open the full app</button>`;
      return;
    }
    const [a, b] = V.mode === "subjects" ? [sub().group || "Subjects", "Choose a subject"] : V.mode === "chapters" ? [sub().name, "Choose a chapter"] : V.mode === "player" ? [chap().title, `${sub().name} · Chapter ${chap().n}`] : [`Tutor: ${MOODS[V.state]}`, chap().title];
    const html = `${V.mode === "subjects" ? '<span class="v-ico none"></span>' : ico("back", "back", "Back")}<p>${esc(a)}<small>${esc(b)}</small></p>${host.voiceHome() ? ico("home", "close", "Home") : ico("close", "close", "Close voice")}`;
    if (topBar.dataset.is === html) return; // so the focus stays on a button while only the tutor's state changes
    topBar.dataset.is = html;
    topBar.innerHTML = html;
  };
  const titles = (i: number): [string, string, string, string] => {
    if (V.mode === "subjects") {
      const x = SUBJECTS[i];
      if (!x) return ["", "No subjects yet", "Your teacher adds them", "Close"];
      return [`Subject ${i + 1} of ${SUBJECTS.length}`, x.name, `${!x.chapters.length ? "No chapters yet" : firstReady(x) < 0 ? "Coming soon" : count(x.chapters.length, "chapter")}${x.book ? ` · ${x.book}` : ""}`, `Open ${x.name}`];
    }
    const x = sub().chapters[i] ?? NOTHING;
    if (x.soon) return [`Chapter ${i + 1} of ${sub().chapters.length}`, x.title, "The audio lesson is not ready yet", SOON];
    const not = missing(x);
    const known = about.get(keyOf(x));
    if (!known && !not) {
      const key = keyOf(x);
      about.set(key, { minutes: 0, lesson: false });
      void host.load(x).then((l) => {
        if (l) about.set(key, { minutes: l.minutes, lesson: l.lesson });
        if (V.open && V.mode === "chapters" && shown === i && sub().chapters[i]?.id === x.id) drawTitle(i);
      }).catch(() => undefined);
    }
    const length = known?.minutes ? `${count(known.minutes, "minute")}${known.lesson ? " with Priya and Ravi" : ""}` : "";
    return [`Chapter ${i + 1} of ${sub().chapters.length}`, x.title, not === "chapter" ? "Not downloaded" : not ? "Audio lesson not downloaded" : length || "Ready to listen", not ? "Download" : "Listen"];
  };
  let shown = -1;
  const drawTitle = (i: number) => {
    shown = i;
    const el = panel.querySelector(".v-title");
    if (!el) return;
    const [a, b, c, go] = titles(i);
    el.innerHTML = `<small>${esc(a)}</small><h2 class="${b.length > 34 ? "longer" : b.length > 16 ? "long" : ""}">${esc(b)}</h2><p>${esc(c)}</p>`;
    const btn = panel.querySelector(".v-go");
    if (btn) {
      btn.textContent = go;
      btn.classList.toggle("soon", go === SOON);
    }
    if (V.mode !== "player") measure(); // a longer title pushes the sea up
    panel.querySelector('[data-v="prev"]')?.setAttribute("aria-disabled", String(i === 0));
    panel.querySelector('[data-v="next"]')?.setAttribute("aria-disabled", String(i >= lastItem()));
    if (V.mode === "player" && V.failed?.id === chap().id && missing()) el.querySelector("p")!.textContent = V.failed.words;
    if (V.dl && V.mode === "player" && V.dl.id === has(items()[i] ?? NOTHING).id) {
      if (btn) btn.textContent = "Downloading";
      el.querySelector("p")!.textContent = `Downloading, ${Math.round(V.dl.p * 100)}%`;
    }
  };
  const greeting = () => {
    const h = new Date().getHours();
    const name = host.student().split(" ")[0];
    return `Good ${h < 12 ? "morning" : h < 17 ? "afternoon" : "evening"}${name ? `, ${name}` : ""}`;
  };
  const paint = (arrive = false) => {
    if (!V.open) return;
    const had = panel.contains(document.activeElement) ? (document.activeElement as HTMLElement).dataset.v : undefined;
    drawTop();
    layer.dataset.mode = V.mode;
    layer.classList.toggle("is-home", V.mode === "home");
    const ready = V.mode === "player" && !missing() && loaded();
    layer.classList.toggle("has-lesson", ready && lesson());
    if (V.mode === "home") panel.innerHTML = `<div class="v-hello"><h2>Tap anywhere to start</h2><p>${esc(greeting())}</p></div>`;
    else if (V.mode === "tutor") {
      panel.innerHTML = '<div class="v-talk"></div><div class="v-row"><button type="button" class="v-go" data-v="mic"></button></div>';
      drawTalk();
    } else if (ready) {
      panel.innerHTML = `${lesson() ? '<div class="v-topic"></div>' : ""}<div class="v-cap"></div>
        <div class="v-scrub" role="slider" tabindex="0" aria-label="Place in the chapter" aria-valuemin="0" aria-valuemax="100"><canvas></canvas></div><div class="v-time"><span></span><span></span></div>
        <div class="v-ctrl"><button type="button" class="v-side quiet" data-v="restart" aria-label="Start this chapter again"><svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 5v5h5 M4.6 10a8 8 0 1 1-.4 4.5"/></svg></button>
        ${lesson() ? skip("prev", "Previous chapter", "M17 6l-7 6 7 6zM7 6v12") : ico("chevron-left", "prev", "Previous chapter", "v-side")}<button type="button" class="v-play" data-v="play"><svg class="v-count" viewBox="0 0 100 100" aria-hidden="true"><circle cx="50" cy="50" r="47"/><circle class="left" cx="50" cy="50" r="47" pathLength="100"/></svg><svg class="v-mark" width="40" height="40" viewBox="0 0 24 24" fill="currentColor" stroke="currentColor" stroke-width="1.2" stroke-linejoin="round" aria-hidden="true"><path d="${PLAY[P.playing ? 1 : 0]}"/></svg></button>${lesson() ? skip("next", "Next chapter", "M7 6l7 6-7 6zM17 6v12") : ico("chevron-right", "next", "Next chapter", "v-side")}
        <button type="button" class="v-side quiet" data-v="speed" aria-label="Speed ${P.rate}">${P.rate}×</button></div>`;
      if (lesson()) drawTopic();
      drawCap(true);
      drawPlay();
    } else {
      panel.innerHTML = `<div class="v-title"></div><div class="v-row">${ico("chevron-left", "prev", "Previous", "v-side")}<button type="button" class="v-go" data-v="${items().length ? "open" : "close"}"></button>${ico("chevron-right", "next", "Next", "v-side")}</div><p class="v-hint">Swipe right for next, left for previous</p>`;
      drawTitle(arrive ? at() : clamp(Math.round(sp.pos.v), 0, lastItem()));
    }
    if (arrive && !calm()) [...panel.children].forEach((el, i) => el.animate([{ opacity: 0, translate: "0 34px" }, { opacity: 1, translate: "0 0" }], { duration: 520, delay: 70 + i * 60, easing: "cubic-bezier(.2,.9,.25,1)", fill: "backwards" }));
    drawDock();
    measure();
    bubbleName();
    if (had) (panel.querySelector<HTMLElement>(`[data-v="${had}"]`) ?? panel.querySelector<HTMLElement>(".v-go, .v-play"))?.focus({ preventScroll: true });
  };
  const sizeOf = (l: Line) => (l.text.length > 260 ? "longest" : l.text.length > (l.who ? 130 : 160) ? "longer" : l.text.length > (l.who ? 85 : 105) ? "long" : "");
  const drawCap = (fresh = false) => {
    const box = panel.querySelector<HTMLElement>(".v-cap"), l = P.lines[P.i];
    if (!box || !l) return;
    if (fresh || !box.firstChild) box.innerHTML = `${l.who ? '<b class="v-who"></b>' : ""}<p class="${sizeOf(l)}" ${l.who ? `data-who="${l.who}"` : ""}>${spans(l.text)}</p>`;
    const who = box.querySelector<HTMLElement>(".v-who");
    if (!who || !l.who) return;
    who.style.setProperty("--who", P.wait ? "#fff" : SPEAKER_COLOUR[l.who]);
    who.textContent = P.wait ? "Your turn to think" : (P.told?.names[l.who] ?? "");
    box.classList.toggle("is-wait", !!P.wait);
  };
  /** Which topic this is, with one mark for each part of the lesson. */
  const drawTopic = (turn = false) => {
    const box = panel.querySelector(".v-topic"), one = parts()[P.part];
    if (!box || !one) return;
    const n = parts().length;
    const number = P.part === 0 ? "The start" : P.part === n - 1 ? "Last part" : `Topic ${P.part} of ${n - 2}`;
    box.innerHTML = `${ico("chevron-left", "topicBack", "Previous topic", "v-ico", `aria-disabled="${P.part === 0}"`)}<p><small>${P.side ? "Explaining it another way" : number}</small>${esc(one.title)}</p>${ico("chevron-right", "topicNext", "Next topic", "v-ico", `aria-disabled="${P.part === n - 1}"`)}
      <div class="v-parts" aria-hidden="true">${parts().map((_, i) => `<i class="${i < P.part ? "done" : i === P.part ? "now" : ""}"></i>`).join("")}</div>`;
    if (turn && !calm()) box.querySelector("p")!.animate([{ opacity: 0, translate: "0 14px" }, { opacity: 1, translate: "0 0" }], { duration: 420, easing: "cubic-bezier(.2,.9,.25,1)" });
  };
  /** The two buttons beside the bubble. While the lesson waits for an answer they change. */
  const drawDock = () => {
    const key = !(V.open && V.mode === "player" && !missing() && lesson()) ? "" : P.wait ? "wait" : parts()[P.part]?.again.length ? "both" : "one";
    if (dock.dataset.key === key) return;
    const held = dock.contains(document.activeElement);
    dock.dataset.key = key;
    const b = (act: string, text: string, off = false) => `<button type="button" class="v-help" data-v="${act}" ${off ? 'aria-disabled="true"' : ""}>${text}</button>`;
    dock.innerHTML = !key ? "" : key === "wait" ? b("more", "More time") + b("ready", "Hear the answer") : b("sayAgain", "Repeat") + b("explain", "Explain again", key === "one");
    if (held) (dock.querySelector("button") ?? bubble).focus({ preventScroll: true });
  };
  const drawPlay = () => {
    const b = panel.querySelector(".v-play");
    if (!b) return;
    b.classList.toggle("is-on", P.playing);
    b.setAttribute("aria-label", P.playing ? "Pause" : "Play");
    const mark = b.querySelector<SVGPathElement>(".v-mark path")!;
    mark.style.setProperty("d", `path("${PLAY[P.playing ? 1 : 0]}")`);
    bubbleName();
  };
  let shapes: HTMLElement[] = [];
  const drawObjects = (was: string | null, deeper: boolean) => {
    const old = [...objects.children] as HTMLElement[], fresh = document.createElement("div");
    fresh.className = "v-deck";
    fresh.innerHTML = items().map((x) => `<div class="v-obj ${("chapters" in x ? firstReady(x) < 0 : x.soon) ? "soon" : ""}">${art(x.art)}</div>`).join("");
    objects.append(fresh);
    shapes = [...fresh.children] as HTMLElement[];
    if (!was || calm()) return old.forEach((o) => o.remove());
    // Going in: the subject opens towards you and its chapters rise out of it. Going back: the reverse.
    old.forEach((o) => {
      o.animate([{ scale: 1, opacity: 1 }, { scale: deeper ? 1.9 : 0.3, opacity: 0 }], { duration: 340, easing: "cubic-bezier(.4,0,.6,1)", fill: "forwards" }).onfinish = () => o.remove();
    });
    fresh.animate([{ scale: deeper ? 0.2 : 1.7, opacity: 0 }, { scale: 1, opacity: 1 }], { duration: 620, delay: 90, easing: "cubic-bezier(.2,1.2,.3,1)", fill: "backwards" });
  };
  const bubbleName = () => {
    const names: Record<Mood, string> = { idle: "Tap to speak", listening: "Stop listening", thinking: "Thinking", speaking: "Stop and speak" };
    bubble.setAttribute("aria-label", V.open && V.mode === "home" ? "Start. Choose a subject" : V.open ? names[V.state] : "Listen: open subjects by voice");
    label.textContent = V.open && !V.ear && !side && V.mode !== "tutor" && V.mode !== "home" ? "Tap to speak" : "";
  };
  const measure = () => {
    W = root.clientWidth || window.innerWidth;
    H = root.clientHeight || window.innerHeight;
    sb = q(".gap.top").offsetHeight;
    nb = q(".gap.bottom").offsetHeight;
    side = W > H && H < 560;
    colW = side ? W * 0.42 : Math.min(W, 640);
    colX = side ? 0 : (W - colW) / 2;
    // The letters follow the text size chosen in Settings, as far as the screen has room for it.
    const wish = [15, 16, 18, 20][host.textSize()] ?? 16;
    const r = Math.max(14, Math.min(wish, Math.max(16, (H - sb - nb) / 40), Math.max(15, W / 21)));
    root.style.setProperty("--r", `${r}px`);
    const tall = (H * 16) / r;
    layer.classList.toggle("side", side);
    layer.classList.toggle("short", tall <= 800 && W <= 760);
    layer.classList.toggle("tiny", tall <= 700 && W <= 760);
    if (V.open) {
      const top = panel.offsetTop;
      big = side ? Math.min(colW * 0.8, H * 0.62) : Math.min(W * 0.8, (top - sb - 60) * 0.8, 360);
      sp.water.to = side ? H * (V.mode === "home" ? 0.72 : 0.64) : V.mode === "home" ? top - big * 0.2 : top + (layer.classList.contains("has-lesson") ? -24 : 2);
    }
    label.style.top = `${H - nb - 25}px`;
  };

  // ---------- listening for a command ----------
  const could = (): string[] => {
    if (V.ask) return ["Yes", "No"];
    if (V.mode === "subjects") {
      const other = SUBJECTS.find((_, i) => i !== V.sub) ?? sub();
      const ch = SUBJECTS.flatMap((s) => s.chapters).find((c) => !c.soon);
      return [other.name && `Open ${other.name}`, ch && `Open ${ch.title}`, "Open tutor", host.voiceHome() ? "Open the full app" : "Help"].filter(Boolean) as string[];
    }
    if (V.mode === "chapters") {
      const ch = sub().chapters[firstReady()];
      return [ch ? `Open chapter ${ch.n}` : "Next chapter", "Open subjects", "Open tutor", "Help"];
    }
    if (missing()) return ["Next chapter", "Open chapters", "Open subjects", "Open tutor"];
    if (!lesson()) return ["Continue", "Open subjects", "Open chapters", "Next chapter", "Start again", "Open tutor"];
    if (P.wait) return ["More time", "Hear the answer", "I did not understand", "Open tutor"];
    return ["Continue", "Next topic", "Repeat", "I did not understand", ...(parts().length > 3 ? [`Open topic ${P.part === 1 ? 2 : 1}`] : []), "Open tutor"];
  };
  const drawEar = () => {
    ear.classList.toggle("on", V.ear);
    ear.inert = !V.ear;
    ui.inert = V.ear;
    if (!V.ear) return;
    const [state, words] = V.state === "listening" ? ["Listening", V.ask ? V.ask.text : "Say where to go"] : ["Tap the bubble to speak", V.deaf || "Say where to go"];
    ear.innerHTML = `<div class="v-hear"><span class="v-state">${icon("voice", 18)}<span>${state}</span></span><p class="v-heard"><span class="ask">${esc(words)}</span></p></div>
      <div class="v-say"><p>You can say</p>${chips(could())}${typeBox("v-say")}</div>`;
    // The bubble comes forward into the space between the words and the choices.
    const words2 = ear.firstElementChild as HTMLElement, from = words2.offsetTop + words2.offsetHeight, to = q(".v-say", ear).offsetTop;
    gapY = side ? H * 0.62 : (from + to) / 2;
    gapSize = side ? 110 : clamp((to - from) * 0.78, 72, 184);
  };
  let stopEar: (() => void) | null = null;
  let hearing = 0;
  const deafen = () => {
    stopEar?.();
    stopEar = null;
  };
  /** Turns the microphone on, a moment after the sound that says so. */
  const hark = (onText: (t: string) => void, onTrouble: (why: Trouble) => void) => {
    deafen();
    later(() => {
      stopEar = listenOnce({
        onText: (t) => {
          hearing = 1;
          onText(t);
        },
        onLevel: (l) => (hearing = Math.max(hearing, l)),
        onEnd: (t) => {
          stopEar = null;
          hear(t);
        },
        onTrouble: (why) => {
          stopEar = null;
          onTrouble(why);
        },
      });
    }, 320);
  };
  const TROUBLE: Record<Trouble, string> = {
    silence: "I did not hear anything. Tap the bubble to try again.",
    denied: "I cannot use the microphone. Allow it in the settings of this phone, or use the buttons.",
    unavailable: "This phone cannot listen now. Use the buttons, or type.",
    network: "Listening needs the internet on this phone. Use the buttons, or type.",
  };
  const heard = (text: string) => {
    const box = ear.querySelector(".v-heard");
    if (!box) return;
    const words = text.split(/\s+/), have = [...box.children].map((el) => el.textContent);
    if (box.querySelector(".ask") || have.some((w, i) => w !== words[i])) box.innerHTML = "";
    words.slice(box.children.length).forEach((w) => box.insertAdjacentHTML("beforeend", `<span>${esc(w)}</span> `));
  };
  const openEar = () => {
    V.resume = V.resume || P.playing;
    pause();
    hush();
    ticket++;
    V.ear = true;
    V.deaf = "";
    mood("listening");
    drawEar();
    SOUND.listen();
    bubble.focus({ preventScroll: true });
    hark(heard, (why) => {
      V.deaf = TROUBLE[why];
      mood("idle");
      drawEar();
      say(V.deaf);
    });
  };
  const shutEar = () => {
    deafen();
    V.ear = false;
    drawEar();
    bubbleName();
    takeFocus();
  };
  const cancelEar = () => {
    ticket++;
    hush();
    shutEar();
    V.ask = null;
    SOUND.shut();
    mood("idle");
    if (V.resume) later(resume, 200);
    V.resume = false;
  };
  /** Something was said, picked or typed. */
  const hear = (text: string) => {
    if (V.state === "thinking" || !text.trim()) return;
    ticket++;
    deafen();
    hush();
    const tutor = V.mode === "tutor";
    if (tutor) {
      Object.assign(T, { you: text.trim(), ans: "", note: T.pending ? T.note : null, chips: [] });
      drawTalk();
    } else heard(text.trim());
    SOUND.heard();
    mood("thinking");
    if (tutor) drawTalk();
    later(() => {
      if (tutor) return void answer(text.trim());
      shutEar();
      mood("idle");
      command(text);
    }, 420);
  };

  const goTo = (hit: Found) => (hit.chapter === undefined ? show("chapters", { s: hit.subject }) : show("player", { s: hit.subject, c: hit.chapter }));
  const command = (text: string): void => {
    const on = V.resume;
    V.resume = false;
    if (V.ask) {
      const { hit } = V.ask;
      V.ask = null;
      if (isYes(text)) return goTo(hit);
      if (isNo(text)) return say("All right. Tap the bubble and say it again.");
    }
    const carryOn = () => on && resume();
    const playing = V.mode === "player" && !missing() && loaded();
    const c = parseCommand(text, { mode: V.mode === "tutor" ? "player" : V.mode, playing, lesson: playing && lesson(), waiting: !!P.wait });
    const n = parts().length;
    switch (c?.do) {
      case "explain": return explain();
      case "moreTime": return moreTime(), resume();
      case "answer": return answerNow();
      case "nextTopic": return topic(P.part + 1);
      case "previousTopic": return topic(P.part - 1);
      case "topic": return c.n >= 1 && c.n <= n - 2 ? topic(c.n) : say(`This chapter has ${count(n - 2, "topic")}.`, { onDone: carryOn });
      case "whichTopic": return say(`This is ${P.part && P.part < n - 1 ? `topic ${P.part} of ${n - 2}, ` : ""}${parts()[P.part].title}.`, { onDone: resume });
      case "repeat": return sayAgain();
      case "tutor": return enterTutor();
      case "teacher": return say("For your teacher, say open tutor first.", { onDone: carryOn });
      case "subjects": return show("subjects");
      case "chapters": return show("chapters", { c: V.c });
      case "help": return say(playing && lesson() ? "You can say: next topic, previous topic, repeat, explain again, start again, open subjects, or open tutor." : "You can say: open subjects, open chapters, open a chapter by its name, continue, or open tutor.", { onDone: carryOn });
      case "fullApp": return openFullApp();
      case "close": return leave();
      case "next": return move(1, on);
      case "previous": return move(-1, on);
      case "back": return goBack();
      case "restart": return restart();
      case "faster": return speed(1);
      case "slower": return speed(-1);
      case "pause": return say("Paused.");
      case "continue": return resume();
    }
    const hit = findPlace(text, SUBJECTS, V.sub);
    if (hit && hit.score >= 0.6) return goTo(hit);
    if (hit && hit.score >= 0.3) {
      V.ask = { text: `Did you mean ${hit.name}?`, hit };
      return say(V.ask.text, { onDone: openEar });
    }
    say("Sorry, I did not catch that. Say open subjects, open chapters, or open tutor.", { onDone: carryOn });
  };
  const speed = (d: 1 | -1 | "cycle") => {
    const now = Math.max(0, SPEEDS.indexOf(P.rate));
    P.rate = SPEEDS[d === "cycle" ? (now + 1) % SPEEDS.length : clamp(now + d, 0, SPEEDS.length - 1)];
    host.setSpeed(P.rate);
    rec.playbackRate = P.rate;
    const b = panel.querySelector('[data-v="speed"]');
    if (b) {
      b.textContent = `${P.rate}×`;
      b.setAttribute("aria-label", `Speed ${P.rate}`);
    }
    if (d !== "cycle") say(`Speed ${P.rate}.`, { onDone: resume });
    else if (P.playing && !P.wait && !P.lines[P.i].file) start(P.i);
  };

  // ---------- the tutor: the only place that uses the internet's AI ----------
  const TELL = "Tell my teacher I did not understand this part";
  const REPLIES = "Did my teacher reply?";
  const usual = () => [...T.usual.slice(0, 1), TELL, REPLIES];
  const enterTutor = (): void => {
    // The tutor needs a chapter. From one that is still coming, it opens for the first that is ready.
    let s: number | undefined = V.sub, c = V.mode === "subjects" ? (V.last[sub().id] ?? firstReady()) : V.c;
    if (sub().chapters[c]?.soon !== false) {
      s = [V.sub, ...SUBJECTS.keys()].find((i) => SUBJECTS[i] && firstReady(SUBJECTS[i]) >= 0);
      if (s === undefined) return say("The tutor is coming soon.");
      c = firstReady(SUBJECTS[s]);
    }
    Object.assign(T, { you: "", ans: "", note: null, pending: null, chips: [], saved: null, said: [], usual: [] });
    show("tutor", { s, c, quiet: true });
    if (V.mode !== "tutor") return;
    SOUND.page();
    const { title } = chap();
    const not = missing() === "chapter";
    wait(not ? Promise.resolve([]) : host.ideas(chap()).catch(() => []), (ideas) => (T.usual = ideas));
    later(() => reply(not ? `${title} is not downloaded, so I cannot answer questions about it yet. I can take a message for your teacher.` : host.online() ? `Tutor is open for ${title}. Ask me anything, or message your teacher.` : "There is no internet. I can read saved answers from this chapter, and keep a message for your teacher.", { chips: usual() }), 420);
  };
  const leaveTutor = () => show("player", { c: V.c, said: missing() ? undefined : `Back to ${chap().title}.` });
  let talk = "";
  const drawTalk = () => {
    const box = panel.querySelector<HTMLElement>(".v-talk");
    if (!box) return;
    const choices = T.chips.length ? T.chips : V.state === "listening" && !T.you ? (T.saved ?? usual()) : [];
    const html = `${T.you ? `<p class="you">${esc(T.you)}</p>` : ""}${T.ans ? `<p class="ans ${T.ans.length > 110 ? "long" : ""}">${spans(T.ans)}</p>` : ""}
      ${T.note ? `<div class="v-note"><small>${esc(T.note.top)}</small><b>${esc(T.note.text)}</b></div>` : ""}
      ${choices.length ? chips(choices) + typeBox("v-ask") : ""}`;
    if (html !== talk || !box.firstElementChild) {
      const typed = box.querySelector("input")?.value;
      talk = html;
      box.innerHTML = html;
      const input = box.querySelector("input");
      if (typed && input) input.value = typed;
    }
    lit(T.on);
    const b = panel.querySelector(".v-go");
    if (b) b.textContent = V.state === "idle" ? "Tap to speak" : "Stop";
    measure();
  };
  const lit = (n: number) => {
    T.on = n;
    const words = panel.querySelectorAll<HTMLElement>(".ans i");
    words.forEach((el, i) => el.classList.toggle("on", i < n));
    const now = words[n - 1], box = panel.querySelector<HTMLElement>(".v-talk");
    // A long answer moves up as it is read.
    if (now && box && box.scrollHeight > box.clientHeight) box.scrollTop = Math.max(box.scrollTop, now.offsetTop - box.clientHeight * 0.6);
  };
  const reply = (text: string, { chips: c = [], note = null, done }: { chips?: string[]; note?: typeof T.note; done?: () => void } = {}) => {
    Object.assign(T, { ans: text, on: 0, note, chips: c, saved: c.length ? c : null });
    const box = panel.querySelector(".v-talk");
    if (box) box.scrollTop = 0;
    say(text, {
      onWord: lit,
      onDone: () => {
        drawTalk();
        done?.();
      },
    });
    drawTalk();
    if (document.activeElement === document.body) takeFocus();
  };
  const draft = (m: string) => {
    const text = sentence(m);
    T.pending = { kind: "send", text };
    reply(`Your message says: ${text} Shall I send it?`, { note: { top: `To ${sub().teacher || "your teacher"}`, text }, chips: ["Yes, send it", "Change it", "No"], done: mic });
  };
  const record = (question: string) => {
    T.pending = { kind: "record" };
    reply(question, { done: mic });
  };
  const send = (text: string) => {
    T.pending = null;
    const ch = chap();
    wait(host.sendToTeacher(sub(), ch, text).catch(() => false), (ok) => {
      if (!ok) {
        T.pending = { kind: "send", text };
        return reply("The message could not be saved. Shall I try again?", { note: { top: `To ${sub().teacher || "your teacher"}`, text }, chips: ["Yes, send it", "No"] });
      }
      SOUND.sent();
      panel.querySelector(".v-note")?.classList.add("gone");
      later(() => reply(host.online() ? "Sent to your teacher." : "Saved. It will go to your teacher when you are online.", { chips: usual() }), calm() ? 50 : 640);
    });
  };
  const answer = async (text: string): Promise<void> => {
    const t = plainWords(text), pending = T.pending;
    if (/^(open|go to|back to|show) (the |my )?subjects?$/.test(t)) return show("subjects");
    if (/^(open|go to|back to|show) (the |my )?chapters?$/.test(t)) return show("chapters", { c: V.c });
    const told = byRules(text);
    if (told?.intent === "leave" && !(pending && isNo(text))) return leaveTutor();
    if (pending?.kind === "record") {
      if (/^(cancel|never ?mind|nothing)\b/.test(t)) {
        T.pending = null;
        return reply("All right.", { chips: usual() });
      }
      return draft((told?.intent === "message" && told.message) || tidyMessage(text) || text);
    }
    if (pending) {
      // Nothing leaves the phone without a clear yes.
      if (isYes(text)) return pending.kind === "send" ? send(pending.text) : draft(pending.text);
      if (wantsChange(text)) return record("All right. Say the message again.");
      T.pending = null;
      if (isNo(text)) return reply("All right, I did not send it.", { chips: usual() });
    }
    const mine = ticket;
    // Only a sentence that mentions the teacher in some unusual way goes to the server to be understood.
    const meant = told ?? (host.online() ? await host.intent(sub(), text).catch(() => null) : null) ?? { intent: "question" as const, message: undefined };
    if (mine !== ticket || gone) return;
    if (meant.intent === "leave") return leaveTutor();
    if (meant.intent === "replies") return replies();
    if (meant.intent === "message") return meant.message ? draft(meant.message) : record("What should I tell your teacher?");
    if (missing() === "chapter") return reply(`Download ${chap().title} first, and then I can answer questions about it. Shall I ask your teacher?`, ((T.pending = { kind: "offer", text }), { chips: ["Yes", "No"], done: mic }));
    const a = await host.ask(sub(), chap(), text, T.said).catch(() => ({ text: "The tutor is not working right now.", unanswered: true, saved: false, next: [] as string[] }));
    if (mine !== ticket || gone) return;
    T.said = [...T.said, { role: "learner" as const, text }, { role: "tutor" as const, text: a.text }].slice(-6);
    if (a.unanswered) {
      T.pending = { kind: "offer", text };
      return reply(`${a.text} Shall I ask your teacher?`, { chips: ["Yes", "No"], done: mic });
    }
    const next = (a.next?.length ? a.next : T.usual.filter((x) => plainWords(x) !== t)).slice(0, 1);
    reply(`${a.saved && !host.online() ? "From your saved answers. " : ""}${a.text}`, { chips: [...next, TELL, REPLIES] });
  };
  const replies = () =>
    wait(host.reply().catch(() => null), (got) => {
      if (!got) return reply("There are no replies yet.", { chips: usual() });
      if (got.fresh) host.heardReply(got.id);
      const opening = !got.fresh ? "Here is the last reply." : got.more ? `Yes, ${got.more + 1} new replies.` : "Yes, one new reply.";
      reply(`${opening} ${got.question ? `You asked: ${sentence(got.question)} ` : ""}Your teacher says: ${sentence(got.text)}${got.more ? " Say any replies, to hear the next one." : ""}`, { chips: [...(got.more ? ["Any replies?"] : T.usual.slice(0, 1)), "Tell my teacher thank you", "Go back to the chapter"] });
    });
  const mic = () => {
    if (V.mode !== "tutor") return;
    if (V.state !== "idle") {
      const stop = V.state !== "speaking";
      ticket++;
      deafen();
      hush();
      mood("idle");
      if (stop) {
        SOUND.shut();
        T.chips = T.saved ?? usual();
        return drawTalk();
      }
    }
    ticket++;
    T.you = "";
    if (!T.pending) Object.assign(T, { ans: "", note: null });
    T.chips = [];
    mood("listening");
    SOUND.listen();
    drawTalk();
    hark(
      (text) => {
        T.you = text;
        drawTalk();
      },
      (why) => {
        T.chips = T.saved ?? usual();
        mood("idle");
        if (!T.pending) T.ans = TROUBLE[why];
        drawTalk();
        say(TROUBLE[why], { onWord: T.pending ? undefined : lit, onDone: drawTalk });
      },
    );
  };

  // ---------- touch ----------
  const tapBubble = () => {
    wake();
    if (!V.open) {
      SUBJECTS = host.subjects();
      show(host.voiceHome() ? "home" : "subjects");
    } else if (V.mode === "home") show("subjects");
    else if (V.mode === "tutor") mic();
    else if (V.ear && V.state !== "idle" && V.state !== "speaking") cancelEar();
    else openEar();
  };
  const homeX = (where: "left" | "middle" | "right") => (where === "left" ? 44 : where === "right" ? W - 44 : W / 2);
  let grab: { x: number; y: number; bx: number; by: number; moved: boolean } | null = null;
  let held: { x: number; y: number } | null = null;
  bubble.addEventListener("pointerdown", (e) => {
    wake();
    grab = { x: e.clientX, y: e.clientY, bx: sp.x.v, by: sp.y.v, moved: false };
    bubble.setPointerCapture(e.pointerId);
  });
  bubble.addEventListener("pointermove", (e) => {
    if (!grab || V.open) return;
    const dx = e.clientX - grab.x, dy = e.clientY - grab.y;
    if (!grab.moved && Math.hypot(dx, dy) < 9) return;
    grab.moved = true;
    tip(false);
    held = { x: clamp(grab.bx + dx, 40, W - 40), y: clamp(grab.by + dy, sb + 50, H - nb - 40) };
  });
  const letGo = (tap: boolean) => {
    if (!grab) return;
    const moved = grab.moved;
    grab = null;
    if (moved && held) {
      const near = berth && Math.hypot(held.x - berth.x, held.y - berth.y) < NEAR;
      V.home = near ? null : { side: held.x < W / 3 ? "left" : held.x > (W * 2) / 3 ? "right" : "middle", up: H - held.y };
      remember("voice-bubble", V.home);
      held = null;
    } else if (tap) tapBubble();
  };
  bubble.addEventListener("pointerup", () => letGo(true));
  bubble.addEventListener("pointercancel", () => letGo(false));
  // The keyboard and TalkBack press it without a pointer.
  bubble.addEventListener("click", (e) => e.detail === 0 && tapBubble());

  let drag: { x: number; t: number; from: number; moved: boolean; px: number; v: number } | null = null;
  let taps = 0, tapTimer = 0;
  ui.addEventListener("pointerdown", (e) => {
    if ((e.target as Element).closest("button,input,.v-scrub") || V.mode === "tutor") return;
    drag = { x: e.clientX, t: e.timeStamp, from: sp.pos.v, moved: false, px: e.clientX, v: 0 };
    ui.setPointerCapture(e.pointerId);
  });
  ui.addEventListener("pointermove", (e) => {
    if (!drag || V.mode === "home") return;
    const dx = e.clientX - drag.x;
    if (!drag.moved && Math.abs(dx) < 9) return;
    drag.moved = true;
    const dt = Math.max(1, e.timeStamp - drag.t);
    drag.v = drag.v * 0.5 + ((e.clientX - drag.px) / dt) * 0.5;
    drag.px = e.clientX;
    drag.t = e.timeStamp;
    let p = drag.from + dx / colW;
    const n = lastItem();
    if (p < 0) p *= 0.3;
    if (p > n) p = n + (p - n) * 0.3;
    Object.assign(sp.pos, { v: p, to: p, s: 0 });
  });
  ui.addEventListener("pointerup", () => {
    const g = drag;
    drag = null;
    if (!g) return;
    if (V.mode === "home") return show("subjects");
    if (!g.moved) {
      if (V.mode !== "player" || missing()) return enter();
      taps++;
      clearTimeout(tapTimer);
      if (taps === 2) {
        taps = 0;
        return restart();
      }
      tapTimer = window.setTimeout(() => {
        taps = 0;
        if (V.mode !== "player" || !V.open) return;
        ticket++;
        toggle();
      }, 270);
      return;
    }
    const off = sp.pos.v - at(), d = Math.abs(g.v) > 0.45 ? Math.sign(g.v) : Math.abs(off) > 0.32 ? Math.sign(off) : 0;
    sp.pos.s = clamp((g.v * 1000) / colW, -7, 7);
    if (d) move(d);
    else sp.pos.to = at();
  });
  ui.addEventListener("pointercancel", () => {
    if (drag) sp.pos.to = at();
    drag = null;
  });

  let scrubbing = false;
  const scrubTo = (e: PointerEvent) => {
    const r = q(".v-scrub", panel).getBoundingClientRect();
    return clamp((e.clientX - r.left) / r.width, 0, 0.999);
  };
  layer.addEventListener("pointerdown", (e) => {
    const s = (e.target as Element).closest(".v-scrub");
    if (!s) return;
    scrubbing = true;
    P.peek = scrubTo(e);
    s.setPointerCapture(e.pointerId);
  });
  layer.addEventListener("pointermove", (e) => {
    if (scrubbing) P.peek = scrubTo(e);
  });
  layer.addEventListener("pointerup", () => {
    if (!scrubbing) return;
    scrubbing = false;
    const f = P.peek ?? 0;
    P.peek = null;
    ticket++;
    hush();
    seek(f);
  });
  layer.addEventListener("pointercancel", () => {
    scrubbing = false;
    P.peek = null;
  });

  const ACTS: Record<string, () => void> = {
    prev: () => move(-1), next: () => move(1), open: enter, close: leave, back: goBack, mic, restart, sayAgain, explain, more: moreTime, ready: answerNow,
    play: () => {
      ticket++;
      toggle();
    },
    topicBack: () => topic(P.part - 1), topicNext: () => topic(P.part + 1), speed: () => speed("cycle"),
    fullApp: () => openFullApp(),
  };
  layer.addEventListener("click", (e) => {
    const target = e.target as Element, act = target.closest<HTMLElement>("[data-v]")?.dataset.v, words = target.closest<HTMLElement>("[data-hear]")?.dataset.hear;
    if (act) ACTS[act]?.();
    else if (words) hear(words);
  });
  layer.addEventListener("submit", (e) => {
    e.preventDefault();
    hear((e.target as HTMLFormElement).querySelector("input")!.value);
  });
  // While someone types, the microphone and the voice keep out of the way.
  layer.addEventListener("focusin", (e) => {
    if (!(e.target as Element).matches("input") || V.state === "idle") return;
    ticket++;
    deafen();
    hush();
    mood("idle");
    if (V.ear) ear.querySelector(".v-state span")!.textContent = "Type below";
  });
  const onKey = (e: KeyboardEvent) => {
    if (!V.open) return;
    const el = e.target as Element;
    if (e.key === "Escape") goBack();
    else if (el.matches?.("input")) return;
    else if (el.closest?.(".v-scrub") && /^Arrow/.test(e.key)) start(clamp(P.i + (/Right|Up/.test(e.key) ? 1 : -1), 0, P.lines.length - 1));
    else if (V.ear || V.mode === "tutor" || V.mode === "home") return;
    else if (e.key === "ArrowRight") move(1);
    else if (e.key === "ArrowLeft") move(-1);
    else return;
    e.preventDefault();
  };
  document.addEventListener("keydown", onKey);

  const tip = (on: boolean) => {
    tipEl?.remove();
    tipEl = null;
    if (!on) return;
    tipEl = Object.assign(document.createElement("div"), { className: "vb-tip", textContent: "Tap to listen" });
    tipEl.setAttribute("aria-hidden", "true");
    root.append(tipEl);
  };

  // ---------- drawing ----------
  const shades = (i: number): Colours => {
    if (V.mode === "home" && !host.contrast()) return NIGHT;
    const { look } = outer() ? (SUBJECTS[i] ?? NOWHERE) : sub();
    const col: Colours = { sky: outer() ? rgb(look.sky) : mix(rgb(look.sky), rgb(look.alt), i / Math.max(1, lastItem())), sea: rgb(look.sea), light: rgb(look.light), accent: rgb(look.accent) };
    if (V.mode === "tutor") col.sky = mix(col.sea, [6, 8, 16], 0.45);
    if (host.contrast()) col.sky = col.sea = [0, 0, 0];
    return col;
  };
  const wanted = (): Colours => {
    const p = clamp(sp.pos.v, 0, lastItem()), a = Math.floor(p), A = shades(a), B = shades(Math.min(lastItem(), a + 1));
    return { sky: mix(A.sky, B.sky, p - a), sea: mix(A.sea, B.sea, p - a), light: mix(A.light, B.light, p - a), accent: mix(A.accent, B.accent, p - a) };
  };
  let col: Colours | null = null, time = 0, loud = 0, wet = "", owed = 0, busy = 0, lift = 0;
  const trail = new Array(110).fill(0) as number[];
  const moment: Moment = { W, H, time, level: 0, core: 0, past: new Array(100).fill(0) as number[], water: 0 };

  const loudness = (now: number): number => {
    if (V.state === "listening") {
      hearing *= 0.9;
      return 0.1 + hearing * 0.85 + 0.05 * Math.sin(now / 170);
    }
    if (P.playing && P.clip && !P.wait) return rec.paused ? 0 : (P.lines[P.i]?.env[Math.floor(rec.currentTime * RATE)] ?? 0);
    if (V.state === "speaking") {
      voice.pulse *= 0.925;
      return voice.pulse < 0.01 ? 0 : 0.16 * Math.min(1, voice.pulse * 3) + voice.pulse * 0.7 + 0.1 * Math.sin(now / 55) * Math.min(1, voice.pulse * 3);
    }
    return 0;
  };

  const tints = { teacher: rgb(SPEAKER_COLOUR.teacher), student: rgb(SPEAKER_COLOUR.student) };
  const WHITE = [255, 255, 255];
  const clock = (t: number) => `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, "0")}`;
  const set = (el: Element, text: string) => {
    if (el.textContent !== text) el.textContent = text;
  };
  const drawScrub = () => {
    const cv = panel.querySelector<HTMLCanvasElement>(".v-scrub canvas"), l = P.lines[P.i];
    if (!cv || !l || !col) return;
    const w = cv.clientWidth, h = cv.clientHeight;
    if (!w) return;
    if (cv.width !== w * 2 || cv.height !== h * 2) {
      cv.width = w * 2;
      cv.height = h * 2;
    }
    const g = cv.getContext("2d")!, n = Math.floor(w / 7), now = P.peek ?? clamp((l.from + inLine()) / P.total, 0, 1);
    g.setTransform(2, 0, 0, 2, 0, 0);
    g.clearRect(0, 0, w, h);
    if (P.bars?.length !== n) {
      const s = P.whole.length / n;
      const raw = Array.from({ length: n }, (_, i) => {
        let m = 0, k = 0;
        for (let j = Math.floor(i * s); j < Math.max((i + 1) * s, i * s + 1) && j < P.whole.length; j++) {
          m += P.whole[j];
          k++;
        }
        return k ? m / k : 0;
      });
      const top = Math.max(...raw), low = Math.min(...raw);
      P.bars = raw.map((v) => (v - low) / (top - low || 1));
    }
    let line = 0;
    P.bars.forEach((v, i) => {
      const f = i / n;
      while (line < P.lines.length - 1 && f * P.total >= P.lines[line].from + P.lines[line].dur) line++;
      const who = P.lines[line].who, tint = who ? tints[who] : WHITE;
      const near = Math.max(0, 1 - Math.abs(f - now) * 14), bar = 7 + v * 27 * (h / 64) + near * (6 + loud * 26) * (h / 64), y = h / 2 + Math.sin(i * 0.34 - time * 3.2) * (P.playing ? 5 : 2.5) * (h / 64);
      g.beginPath();
      g.roundRect(i * 7 + 1.5, y - bar / 2, 4.2, bar, 2.1);
      g.fillStyle = f <= now ? css(near > 0.5 && !who ? col!.accent : tint) : css(who ? mix(tint, WHITE, 0.35) : tint, who ? 0.42 : 0.34);
      g.fill();
    });
    const s = q(".v-scrub", panel), times = panel.querySelectorAll(".v-time span");
    s.setAttribute("aria-valuenow", String(Math.round(now * 100)));
    s.setAttribute("aria-valuetext", `Sentence ${P.i + 1} of ${P.lines.length}`);
    set(times[0], clock(now * P.total));
    set(times[1], clock(P.total));
    const left = panel.querySelector<SVGElement>(".v-count .left");
    if (left) {
      (left.parentNode as SVGElement).style.opacity = P.wait ? "1" : "0";
      if (P.wait) left.style.strokeDasharray = `${clamp(P.wait.left / P.wait.of, 0, 1) * 100} 100`;
    }
    const cap = q(".v-cap", panel), words = cap.querySelectorAll("i"), f = P.wait ? 1 : l.file ? inLine() / l.spoken : inLine() / l.dur;
    let seen = 0, last: HTMLElement | null = null;
    words.forEach((el) => {
      const on = seen / (l.text.length || 1) <= f || (!P.playing && !f);
      el.classList.toggle("on", on);
      if (on) last = el;
      seen += el.textContent!.length + 1;
    });
    if (cap.scrollHeight > cap.clientHeight + 4 && last && P.playing) cap.scrollTop = (last as HTMLElement).offsetTop - cap.clientHeight * 0.55;
  };

  /** The lowest place that is free of the app's own bars. Looked up a few times a second, not with every frame. */
  let free = 0, looked = 0, covered = true;
  /** The bubble's own place on this page: in the curve of the footer, or small in the top corner. Wide screens have none. */
  /** The hint is for the first page: elsewhere it would cover buttons, and never a short message. */
  let hinting = true;
  let berth: { x: number; y: number; small: boolean } | null = null;
  const look = (now: number) => {
    if (now - looked < 120) return;
    looked = now;
    const spot = [...document.querySelectorAll<HTMLElement>("[data-dock]")].filter((el) => el.getClientRects().length).pop();
    const r = spot?.getBoundingClientRect(), bar = spot?.closest(".footbar")?.getBoundingClientRect();
    berth = r ? { x: r.left + r.width / 2, y: bar ? bar.top + 15 : r.top + r.height / 2, small: !bar } : null;
    hinting = (!berth || !!document.querySelector(".home")) && !document.querySelector(".toast");
    free = H - nb;
    document.querySelectorAll(BARS).forEach((el) => {
      const r = el.getBoundingClientRect();
      if (r.height && r.bottom > H * 0.5 && r.top > H * 0.35 && r.top < free) free = r.top;
    });
    covered = [...document.querySelectorAll('[role="dialog"]')].some((el) => el !== layer && !(spot && el.contains(spot))) || !!document.querySelector(".sheet") || (!spot && !!document.querySelector(".page-viewer"));
  };
  const place = (now: number) => {
    const line = V.open && V.mode === "player" && lesson() && !missing() ? P.lines[P.i] : undefined;
    sp.duo.to = line ? 1 : 0;
    for (const k of SPEAKERS) sp[k].to = !line ? 0 : P.wait ? 0.55 : P.playing && line.who === k ? 1 : 0;
    sp.core.to = !line || P.wait ? middle() : colX + colW * (line.who === "student" ? 0.8 : 0.2);
    if (V.open) {
      const orb = Math.min(216, (sp.water.to - sb - 64) * 0.84), breathe = calm() ? 1 : 1 + 0.018 * Math.sin(time * 1.7);
      sp.x.to = middle();
      sp.y.to = V.ear ? gapY : V.mode === "home" ? sp.water.to - big * 0.34 : V.mode === "tutor" ? sp.water.to - orb * 0.46 - 8 : H - nb - (side ? 44 : 68);
      sp.size.to = V.ear ? gapSize : V.mode === "home" ? big * breathe : V.mode === "tutor" ? Math.max(84, orb) : side ? 68 : 78;
    } else {
      look(now);
      const own = !V.home && berth, wide = W >= 840;
      sp.x.to = held?.x ?? (own ? own.x : homeX(V.home?.side ?? (wide ? "right" : "middle")));
      sp.y.to = held?.y ?? (own ? own.y : clamp(V.home ? H - V.home.up : free, sb + 60, free - 46));
      sp.size.to = covered ? 0 : own ? (own.small && !held ? 46 : 66) : 68;
      // The footer rises around the bubble only while it is there.
      const away = V.home || held ? "away" : "";
      if ((document.documentElement.dataset.bubble ?? "") !== away) document.documentElement.dataset.bubble = away;
    }
    if (grab) sp.size.to *= 0.88;
  };

  const drawTip = () => {
    if (!tipEl) return;
    const w = tipEl.offsetWidth / 2;
    const x = clamp(sp.x.v, w + 8, W - w - 8);
    tipEl.style.transform = `translate(${x - w}px,${sp.y.v - 92}px)`;
    tipEl.style.setProperty("--at", `${sp.x.v - x + w}px`);
    tipEl.style.visibility = sp.size.to && hinting ? "" : "hidden";
  };
  let last = performance.now(), raf = 0, sleeping = 0, awake = performance.now() + 2500;
  /** The screen is about to change, so draw every frame for a while. */
  const wake = () => {
    awake = performance.now() + 1500;
    if (!sleeping) return;
    clearTimeout(sleeping);
    sleeping = 0;
    raf = requestAnimationFrame(frame);
  };
  const frame = (now: number) => {
    const resting = !V.open && sp.open.v < 0.004 && !grab && now > awake && V.state === "idle";
    // The small bubble moves gently, which needs few pictures a second: a phone's battery is worth more.
    if (resting) sleeping = window.setTimeout(() => ((sleeping = 0), (raf = requestAnimationFrame(frame))), calm() ? 400 : 60);
    else raf = requestAnimationFrame(frame);
    const dt = Math.min(resting ? 0.1 : 0.05, (now - last) / 1000);
    last = now;
    if (document.hidden) return;
    place(now);
    stepSprings(springs, dt, calm());
    if (resting && [sp.x, sp.y, sp.size].some((s) => Math.abs(s.to - s.v) > 1)) wake();
    if (!calm()) time += dt;
    const target = loudness(now);
    loud += (target - loud) * (target > loud ? 0.42 : 0.15);
    // A steady 60 steps a second however fast the screen draws, then rounded off so the water has no sharp points.
    for (owed += dt * 60; owed >= 1; owed--) {
      trail.unshift(calm() ? loud * 0.4 : loud);
      trail.length = 110;
    }
    busy += ((V.state === "thinking" ? 1 : 0) - busy) * Math.min(1, dt * 7);
    lift += ((V.state === "listening" ? 1 : 0) - lift) * Math.min(1, dt * 7);
    const showing = V.open || sp.open.v >= 0.004;
    if (showing) {
      Object.assign(moment, { W, H, time, level: loud, core: sp.core.v, water: sp.water.v });
      for (let i = 0; i < 100; i++) {
        let m = 0, n = 0;
        for (let j = Math.max(0, i - 7); j <= i + 7 && j < 110; j++) {
          const w = 8 - Math.abs(j - i);
          m += trail[j] * w;
          n += w;
        }
        moment.past[i] = m / n;
      }
    }
    const bob = V.open && !V.ear && (V.mode === "tutor" || V.mode === "home") && col ? -height(middle(), FRONT[0], moment) * 0.5 : 0;
    const size = Math.max(0, sp.size.v);
    bubble.style.transform = `translate(${sp.x.v}px,${sp.y.v + bob}px) scale(${size / 186})`;
    bubble.style.visibility = size < 2 ? "hidden" : "";
    ring.style.transform = `translate(${sp.x.v}px,${sp.y.v + bob}px) scale(${size / 84})`;
    label.style.transform = `translateX(${middle() - W / 2}px)`;
    drawTip();
    if (size >= 2) drawBubble(ink, { size, time, level: loud, busy, lift, speaking: V.state === "speaking", idle: V.state === "idle" });
    if (!showing) {
      layer.classList.remove("on");
      sp.open.v = Math.max(0, sp.open.v);
      return;
    }
    const reach = Math.hypot(W, H) * 1.02;
    layer.style.clipPath = sp.open.v > 0.985 && V.open ? "none" : `circle(${Math.max(0, sp.open.v) * reach}px at ${sp.x.v}px ${sp.y.v}px)`;
    const want = wanted(), f = calm() ? 1 : Math.min(1, dt * 9);
    col = col ? { sky: mix(col.sky, want.sky, f), sea: mix(col.sea, want.sea, f), light: mix(col.light, want.light, f), accent: mix(col.accent, want.accent, f) } : want;
    const key = css(col.sky) + css(col.sea) + css(col.accent);
    if (key !== wet) {
      wet = key;
      layer.style.background = css(col.sky);
      body.style.background = css(col.sea);
      layer.style.setProperty("--v-sea", css(col.sea));
      layer.style.setProperty("--v-accent", css(col.accent));
    }
    if (V.dl && V.mode === "player" && V.dl.id === chap().id) sp.water.v += (sp.water.to - V.dl.p * Math.min(150, sp.water.to * 0.4) - sp.water.v) * 0.2;
    body.style.transform = `translateY(${sp.water.v + SEA - SURF - 2}px)`;
    sun.style.transform = `translate(${middle() - W / 2}px,${sp.water.v - 110}px) scale(${1 + loud * 0.22})`;
    sun.style.opacity = String(1 - sp.tutor.v * 0.72);
    drawSea(back, BACK, true, col, moment);
    drawSea(front, FRONT, false, col, moment);
    const room = sp.water.v - sb - 64, zoom = clamp(room / 232, 0.4, 1.22) * (1 - sp.duo.v * 0.2), rise = height(middle(), BACK[1], moment);
    const tilt = (height(middle() + 60, FRONT[0], moment) - height(middle() - 60, FRONT[0], moment)) * -0.16;
    shapes.forEach((o, i) => {
      const off = sp.pos.v - i, far = Math.abs(off);
      o.style.visibility = far > 1.15 || sp.tutor.v > 0.97 ? "hidden" : "";
      // Sideways the words are beside the picture, so the next one fades before it gets there.
      o.style.opacity = side ? String(clamp(1.7 - far * 2.4, 0, 1)) : "";
      if (far <= 1.15) o.style.transform = `translate(${middle() + off * colW * 0.94}px,${sp.water.v + 24 - 106 * zoom - rise * 0.55 - Math.sin(Math.min(1, far) * Math.PI) * 26 - sp.tutor.v * 60}px) rotate(${tilt + off * 24}deg) scale(${zoom * (1 - far * 0.3) * (1 - sp.tutor.v)})`;
    });
    const title = panel.querySelector<HTMLElement>(".v-title");
    if (title) {
      const i = clamp(Math.round(sp.pos.v), 0, lastItem()), off = sp.pos.v - i;
      if (i !== shown && !V.dl) {
        drawTitle(i);
        if (drag) SOUND.tick();
      }
      title.style.transform = `translateX(${off * colW * 0.8}px)`;
      title.style.opacity = String(1 - Math.min(1, Math.abs(off) * 2.1));
    }
    // Priya and Ravi float on either side; the one who speaks comes up, and the waves start there.
    if (sp.duo.v > 0.01 || sp.duo.to)
      duo.forEach((el) => {
        const k = el.dataset.who as Speaker, a = sp[k].v, wide = clamp(colW * 0.24, 76, 104), x = colX + (k === "student" ? colW - wide * 0.68 : wide * 0.68);
        const y = sp.water.v - wide * 0.3 - a * 26 - height(x, FRONT[0], moment) * 0.5 + (1 - sp.duo.v) * 150, lively = clamp(a, 0, 1);
        el.style.width = el.style.height = `${wide}px`;
        el.style.margin = `${-wide / 2}px`;
        el.style.transform = `translate(${x + (sp.pos.v - V.c) * colW}px,${y}px) scale(${(0.84 + a * 0.24) * (1 + a * loud * 0.05)})`;
        el.style.opacity = String(clamp(sp.duo.v * 1.4, 0, 1));
        el.style.filter = `brightness(${(0.88 + lively * 0.12).toFixed(2)}) saturate(${(0.7 + lively * 0.3).toFixed(2)})`;
        el.style.setProperty("--ring", `${3 + a * (2 + loud * 6)}px`);
      });
    duoBox.style.visibility = sp.duo.v > 0.01 ? "" : "hidden";
    if (V.mode === "player") drawScrub();
  };

  const onResize = () => {
    measure();
    if (V.ear) drawEar();
    wake();
  };
  window.addEventListener("resize", onResize);
  // Another page has its own place for the bubble.
  const onPage = () => {
    looked = 0;
    wake();
  };
  window.addEventListener("alp:route", onPage);
  measure();
  bubbleName();
  look(performance.now());
  place(performance.now());
  sp.x.v = sp.x.to;
  sp.y.v = sp.y.to;
  if (!remembered("voice-tip")) {
    tip(true);
    window.setTimeout(() => {
      if (tipEl) remember("voice-tip", true);
      tip(false);
    }, 9000);
  }
  raf = requestAnimationFrame(frame);

  return {
    refresh() {
      const next = host.subjects();
      const same = JSON.stringify(next) === JSON.stringify(SUBJECTS);
      const s = sub().id, c = chap().id;
      SUBJECTS = next;
      V.sub = Math.max(0, SUBJECTS.findIndex((x) => x.id === s));
      V.c = Math.max(0, sub().chapters.findIndex((x) => x.id === c));
      if (!V.open && !Object.keys(V.last).length) begin();
      if (!P.playing) P.rate = host.speed();
      measure();
      if (V.open && !same && !P.playing && !V.ear && V.mode !== "tutor" && V.mode !== "home") {
        Object.assign(sp.pos, { v: at(), to: at(), s: 0 });
        drawObjects(null, false);
        paint();
      }
      wake();
    },
    home(welcome, from) {
      if (V.open && V.mode === "home") return;
      show("home", { quiet: welcome });
      if (!welcome) return;
      if (from) {
        // The sensor's circle becomes the bubble.
        sp.open.v = sp.tutor.v = 1;
        sp.water.v = sp.water.to;
        col = null;
        Object.assign(sp.x, { v: from.left + from.width / 2, s: 0 });
        Object.assign(sp.y, { v: from.top + from.height / 2, s: 0 });
        Object.assign(sp.size, { v: from.width, s: 0 });
      }
      const name = host.student().split(" ")[0];
      later(() => announce(true, `Welcome back${name ? `, ${name}` : ""}. `), 700);
    },
    press: tapBubble,
    playing: () => V.open && P.playing && !P.wait,
    close: () => close({ now: true }),
    destroy() {
      if (V.open) close({ now: true });
      gone = true;
      ticket++;
      deafen();
      hush();
      endWait();
      forget();
      cancelAnimationFrame(raf);
      clearTimeout(sleeping);
      clearInterval(listening);
      document.removeEventListener("keydown", onKey);
      window.removeEventListener("resize", onResize);
      window.removeEventListener("alp:route", onPage);
      delete document.documentElement.dataset.bubble;
      root.remove();
    },
  };
}
