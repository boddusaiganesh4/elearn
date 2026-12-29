import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { getFileBytes } from "../db/db";
import { t } from "../i18n";
import { stripMarkers } from "../tutor/search";
import { checkVoices, hasVoice, speakAloud, stopSpeaking } from "../lib/tts";
import { Dialog } from "../components/Dialog";
import { Icon } from "../components/Icon";
import { Pick, Toggle } from "../components/Rows";
import { formatBytes } from "../lib/crypto";
import { coverIn, subjectOf } from "../lib/library";
import { lookStyle } from "../lib/look";
import { darkInFront } from "../lib/systemBars";
import { useApp } from "../state/app";
import { isAudioClip } from "../sync/install";

export interface AudioItem {
  sentenceId: string;
  text: string;
  level: "standard" | "simple";
  chapterId: string;
  version: number;
  /** The recording of the sentence, in the chapter's audio download. */
  file?: string;
  lang: string;
}

export type AudioMode = "pack" | "speech" | "none";

interface AudioCtx {
  active: boolean;
  playing: boolean;
  current: AudioItem | null;
  mode: AudioMode;
  speed: number;
  note: string;
  /** Whether the reader scrolls along with the voice. */
  follow: boolean;
  play: (queue: AudioItem[], start?: number) => void;
  toggle: () => void;
  next: () => void;
  prev: () => void;
  stop: () => void;
  setSpeed: (s: number) => void;
}


/** Drawn full: a play button of lines looks empty. */
const ICON = {
  prev: "M6 6h2v12H6zM9.5 12 18 6v12z",
  next: "M16 6h2v12h-2zM6 18V6l8.5 6z",
  play: "M8 5v14l11-7z",
  pause: "M6 5h4v14H6zM14 5h4v14h-4z",
};
export const PlayerIcon = ({ name, size = 24 }: { name: keyof typeof ICON; size?: number }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d={ICON[name]} fill="currentColor" /></svg>
);

// The player's own height, which grows with a message or a larger text size: pages leave that much room (--player).
const heights = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(([e]) => {
  const h = (e?.target as HTMLElement | undefined)?.offsetHeight;
  if (h) document.documentElement.style.setProperty("--dock-h", `${h}px`);
});
const measure = (el: HTMLElement | null) => (el ? heights?.observe(el) : heights?.disconnect());

const SPEEDS = [0.75, 1, 1.25, 1.5];
export const nextSpeed = (s: number) => SPEEDS[(SPEEDS.indexOf(s) + 1) % SPEEDS.length];

const Ctx = createContext<AudioCtx | null>(null);

export function useAudio(): AudioCtx {
  const v = useContext(Ctx);
  if (!v) throw new Error("AudioProvider missing");
  return v;
}

export function speak(text: string, lang: string, rate = 1, onEnd?: () => void, onFail?: () => void): boolean {
  return speakAloud(stripMarkers(text), lang, rate, onEnd, onFail);
}

export { hasVoice };

export function AudioProvider({ initialSpeed, onSpeed, children }: { initialSpeed: number; onSpeed: (s: number) => void; children: ReactNode }) {
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const urlRef = useRef<string | null>(null);
  const queueRef = useRef<AudioItem[]>([]);
  const indexRef = useRef(0);
  const tokenRef = useRef(0);
  const [index, setIndex] = useState(0);
  const [active, setActive] = useState(false);
  const [playing, setPlaying] = useState(false);
  const [mode, setMode] = useState<AudioMode>("none");
  const [note, setNote] = useState("");
  const [speed, setSpeedState] = useState(initialSpeed);
  const speedRef = useRef(initialSpeed);
  const [full, setFull] = useState(false);
  const [follow, setFollow] = useState(true);
  const [repeat, setRepeat] = useState(false);
  const repeatRef = useRef(false);
  repeatRef.current = repeat;
  /** Minutes until the sound stops by itself; 0 is off. */
  const [sleep, setSleep] = useState(0);

  const app = useApp();

  useEffect(() => checkVoices(), []);
  // The full player is a dark page: the phone's own icons turn light over it.
  useEffect(() => {
    if (!full) return;
    darkInFront(true);
    return () => darkInFront(false);
  }, [full]);

  const release = useCallback(() => {
    if (urlRef.current) URL.revokeObjectURL(urlRef.current);
    urlRef.current = null;
  }, []);

  const halt = useCallback(() => {
    tokenRef.current++;
    audioRef.current?.pause();
    stopSpeaking();
    setPlaying(false);
  }, []);

  const playIndex = useCallback(
    async (i: number): Promise<void> => {
      const item = queueRef.current[i];
      if (!item) {
        halt();
        return;
      }
      halt();
      const token = tokenRef.current;
      indexRef.current = i;
      setIndex(i);
      const advance = () => {
        if (token !== tokenRef.current) return;
        if (repeatRef.current) void playIndex(i);
        else if (i + 1 < queueRef.current.length) void playIndex(i + 1);
        else setPlaying(false);
      };
      const bytes = item.file ? await getFileBytes(item.chapterId, item.version, item.file) : undefined;
      if (token !== tokenRef.current) return;
      if (bytes && audioRef.current) {
        release();
        urlRef.current = URL.createObjectURL(new Blob([bytes], { type: "audio/ogg; codecs=opus" }));
        const el = audioRef.current;
        el.src = urlRef.current;
        el.playbackRate = speedRef.current;
        el.onended = advance;
        el.onerror = advance;
        setMode("pack");
        setNote("");
        try {
          await el.play();
          setPlaying(true);
        } catch {
          setPlaying(false);
        }
        return;
      }
      const failed = () => {
        if (token !== tokenRef.current) return;
        setMode("none");
        setNote(t("audio.none"));
        setPlaying(false);
      };
      if (speak(item.text, item.lang, speedRef.current, advance, failed)) {
        setMode("speech");
        setNote(t("audio.speech"));
        setPlaying(true);
        return;
      }
      setMode("none");
      setNote(t("audio.none"));
      setPlaying(false);
    },
    [halt, release],
  );

  const play = useCallback(
    (queue: AudioItem[], start = 0) => {
      if (!queue.length) return;
      queueRef.current = queue;
      setActive(true);
      void playIndex(start);
    },
    [playIndex],
  );

  const toggle = useCallback(() => {
    if (!active) return;
    if (playing) {
      audioRef.current?.pause();
      stopSpeaking();
      tokenRef.current++;
      setPlaying(false);
    } else void playIndex(indexRef.current);
  }, [active, playing, playIndex]);

  const next = useCallback(() => {
    if (indexRef.current + 1 < queueRef.current.length) void playIndex(indexRef.current + 1);
  }, [playIndex]);
  const prev = useCallback(() => {
    if (indexRef.current > 0) void playIndex(indexRef.current - 1);
  }, [playIndex]);

  const stop = useCallback(() => {
    halt();
    release();
    queueRef.current = [];
    setActive(false);
    setFull(false);
    setSleep(0);
    setNote("");
  }, [halt, release]);

  useEffect(() => {
    if (!sleep) return;
    const timer = window.setTimeout(() => {
      halt();
      setSleep(0);
    }, sleep * 60_000);
    return () => window.clearTimeout(timer);
  }, [sleep, halt]);

  const setSpeed = useCallback(
    (s: number) => {
      speedRef.current = s;
      setSpeedState(s);
      if (audioRef.current) audioRef.current.playbackRate = s;
      onSpeed(s);
    },
    [onSpeed],
  );

  useEffect(
    () => () => {
      halt();
      release();
    },
    [halt, release],
  );

  const current = active ? (queueRef.current[index] ?? null) : null;
  const line = current ? stripMarkers(current.text) : "";
  // Read by the phone's voice although the chapter has recordings: offer them. The next sentence uses them once they are here.
  const pack = current?.file ? app.packs.find((p) => p.chapterId === current.chapterId) : undefined;
  const offer = pack && !pack.audioReady && app.online && !app.progress[pack.chapterId] ? pack.manifest.files.filter((f) => isAudioClip(f.path)).reduce((n, f) => n + f.bytes, 0) : 0;
  const value = useMemo<AudioCtx>(
    () => ({ active, playing, current, mode, speed, note, follow, play, toggle, next, prev, stop, setSpeed }),
    [active, playing, current, mode, speed, note, follow, play, toggle, next, prev, stop, setSpeed],
  );

  return (
    <Ctx.Provider value={value}>
      {children}
      <audio ref={audioRef} preload="none" data-testid="audio-element" />
      {active && current && (
        <section ref={measure} className="dock" aria-label={t("player.label")}>
          {offer > 0 && (
            <button type="button" className="btn tonal dock-get" onClick={() => void app.downloadAudio(current.chapterId)}><Icon name="download" /> {t("audio.download", { size: formatBytes(offer) })}</button>
          )}
          <button type="button" className="play-btn" onClick={toggle} aria-label={playing ? t("player.pause") : t("player.play")}>
            <PlayerIcon name={playing ? "pause" : "play"} />
          </button>
          <button type="button" className="dock-text" onClick={() => setFull(true)}>
            <span className="dock-line" lang={current.lang}>{line}</span>
            {mode === "none" && <span className="dock-note">{note}</span>}
            <span className="sr-only">{t("player.open")}</span>
          </button>
          <button type="button" className="speed-btn" onClick={() => setSpeed(nextSpeed(speed))} aria-label={`${t("player.speed")} ${speed}×`}>
            {speed}×
          </button>
          <button type="button" className="icon-btn ghost" onClick={stop} aria-label={t("player.close")}>
            <Icon name="close" />
          </button>
          <span className="sr-only" role="status">{note}</span>
        </section>
      )}
      {active && current && full && (
        <Dialog room={lookStyle(subjectOf(app.classes, current.chapterId), coverIn(app.classes, current.chapterId))} title={t("player.now")} onClose={() => setFull(false)}>
          <p className="player-line" lang={current.lang}>{line}</p>
          <div className="bar" aria-hidden="true"><span style={{ width: `${((index + 1) / queueRef.current.length) * 100}%` }} /></div>
          <p className="player-pos">{t("player.pos", { n: index + 1, total: queueRef.current.length })}</p>
          <div className="player-controls">
            <button type="button" className="play-btn side" onClick={prev} aria-label={t("player.prev")} disabled={index === 0}><PlayerIcon name="prev" size={30} /></button>
            <button type="button" className={`play-btn big${playing ? " on" : ""}`} onClick={toggle} aria-label={playing ? t("player.pause") : t("player.play")}><PlayerIcon name={playing ? "pause" : "play"} size={40} /></button>
            <button type="button" className="play-btn side" onClick={next} aria-label={t("player.next")} disabled={index + 1 >= queueRef.current.length}><PlayerIcon name="next" size={30} /></button>
          </div>
          <div className="list">
            <Toggle title={t("player.repeat")} sub={t("player.repeat_sub")} on={repeat} onChange={setRepeat} />
            <Pick title={t("player.speed")} value={speed} options={SPEEDS.map((v) => [v, `${v}×`])} onChange={setSpeed} />
            <Pick title={t("player.sleep")} value={sleep} options={[0, 10, 20, 30].map((v) => [v, v ? t("player.minutes", { n: v }) : t("player.off")])} onChange={setSleep} />
            <Toggle title={t("player.follow")} sub={t("player.follow_sub")} on={follow} onChange={setFollow} />
          </div>
        </Dialog>
      )}
    </Ctx.Provider>
  );
}
