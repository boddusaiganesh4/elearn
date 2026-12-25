/** Counts time learning and time listening, ten seconds at a go, only while something is really happening. */
import { useEffect, useRef } from "react";
import { useAudio } from "../audio/AudioProvider";
import { addToDay } from "../state/activity";
import { voiceIsOpen } from "../voice/back";

const TICK = 10;
/** A screen left open and untouched stops counting. */
const IDLE_MS = 90_000;
const INPUT = ["pointerdown", "keydown", "wheel", "touchmove", "scroll"] as const;

export function StudyClock({ studying }: { studying: boolean }) {
  const { playing } = useAudio();
  const now = useRef({ studying, playing });
  now.current = { studying, playing };
  const touched = useRef(Date.now());

  useEffect(() => {
    const touch = () => {
      touched.current = Date.now();
    };
    INPUT.forEach((e) => window.addEventListener(e, touch, { passive: true, capture: true }));
    const timer = window.setInterval(() => {
      if (voiceIsOpen()) return; // the voice screens count for themselves
      const listening = now.current.playing;
      const learning = now.current.studying && document.visibilityState === "visible" && (listening || Date.now() - touched.current < IDLE_MS);
      if (listening || learning) void addToDay({ learn: learning ? TICK : 0, listen: listening ? TICK : 0 });
    }, TICK * 1000);
    return () => {
      window.clearInterval(timer);
      INPUT.forEach((e) => window.removeEventListener(e, touch, { capture: true }));
    };
  }, []);

  return null;
}
