import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { getFileBytes } from "../db/db";
import { t } from "../i18n";
import { stripMarkers } from "../tutor/search";

export interface AudioItem {
  sentenceId: string;
  text: string;
  level: "standard" | "simple";
  chapterId: string;
  version: number;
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
  play: (queue: AudioItem[], start?: number) => void;
  toggle: () => void;
  next: () => void;
  prev: () => void;
  stop: () => void;
  setSpeed: (s: number) => void;
}


const Svg = ({ d }: { d: string }) => (
  <svg width="20" height="20" viewBox="0 0 24 24" aria-hidden="true" focusable="false">
    <path d={d} fill="currentColor" />
  </svg>
);
const ICON = {
  prev: "M6 6h2v12H6zM9.5 12 18 6v12z",
  next: "M16 6h2v12h-2zM6 18V6l8.5 6z",
  play: "M8 5v14l11-7z",
  pause: "M6 5h4v14H6zM14 5h4v14h-4z",
  close: "M6.4 5 12 10.6 17.6 5 19 6.4 13.4 12 19 17.6 17.6 19 12 13.4 6.4 19 5 17.6 10.6 12 5 6.4z",
};

const Ctx = createContext<AudioCtx | null>(null);

export function useAudio(): AudioCtx {
  const v = useContext(Ctx);
  if (!v) throw new Error("AudioProvider missing");
  return v;
}

export function hasVoice(lang: string): boolean {
  if (typeof speechSynthesis === "undefined") return false;
  return speechSynthesis.getVoices().some((v) => v.lang.toLowerCase().startsWith(lang.toLowerCase()));
}

export function speak(text: string, lang: string, rate = 1, onEnd?: () => void): boolean {
  if (typeof speechSynthesis === "undefined" || !hasVoice(lang)) return false;
  const u = new SpeechSynthesisUtterance(stripMarkers(text));
  u.lang = lang;
  u.rate = rate;
  u.onend = () => onEnd?.();
  u.onerror = () => onEnd?.();
  speechSynthesis.cancel();
  speechSynthesis.speak(u);
  return true;
}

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

  const release = useCallback(() => {
    if (urlRef.current) URL.revokeObjectURL(urlRef.current);
    urlRef.current = null;
  }, []);

  const halt = useCallback(() => {
    tokenRef.current++;
    audioRef.current?.pause();
    if (typeof speechSynthesis !== "undefined") speechSynthesis.cancel();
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
        if (i + 1 < queueRef.current.length) void playIndex(i + 1);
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
        setNote(t("audio.pack"));
        try {
          await el.play();
          setPlaying(true);
        } catch {
          setPlaying(false);
        }
        return;
      }
      if (speak(item.text, item.lang, speedRef.current, advance)) {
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
      if (typeof speechSynthesis !== "undefined") speechSynthesis.cancel();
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
    setNote("");
  }, [halt, release]);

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
  const value = useMemo<AudioCtx>(
    () => ({ active, playing, current, mode, speed, note, play, toggle, next, prev, stop, setSpeed }),
    [active, playing, current, mode, speed, note, play, toggle, next, prev, stop, setSpeed],
  );

  return (
    <Ctx.Provider value={value}>
      {children}
      <audio ref={audioRef} preload="none" data-testid="audio-element" />
      {active && current && (
        <section className="dock" aria-label={t("player.label")}>
          <div className="dock-text" lang={current.lang}>
            <span className="dock-line">{stripMarkers(current.text)}</span>
            <span className="dock-note" role="status" lang={document.documentElement.lang}>
              {note}
            </span>
          </div>
          <div className="dock-controls">
            <button type="button" className="icon-btn" onClick={prev} aria-label={t("player.prev")} disabled={index === 0}>
              <Svg d={ICON.prev} />
            </button>
            <button type="button" className="icon-btn primary" onClick={toggle} aria-label={playing ? t("player.pause") : t("player.play")}>
              <Svg d={playing ? ICON.pause : ICON.play} />
            </button>
            <button type="button" className="icon-btn" onClick={next} aria-label={t("player.next")} disabled={index + 1 >= queueRef.current.length}>
              <Svg d={ICON.next} />
            </button>
            <label className="dock-speed">
              <span className="sr-only">{t("player.speed")}</span>
              <select value={speed} onChange={(e) => setSpeed(Number(e.target.value))} aria-label={t("player.speed")}>
                {[0.75, 1, 1.25, 1.5].map((s) => (
                  <option key={s} value={s}>
                    {s}×
                  </option>
                ))}
              </select>
            </label>
            <button type="button" className="icon-btn" onClick={stop} aria-label={t("player.close")}>
              <Svg d={ICON.close} />
            </button>
          </div>
        </section>
      )}
    </Ctx.Provider>
  );
}
