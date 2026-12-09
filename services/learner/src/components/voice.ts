import { useCallback, useEffect, useRef, useState } from "react";

interface RecognitionLike {
  lang: string;
  interimResults: boolean;
  onresult: ((e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
  onend: (() => void) | null;
  onerror: (() => void) | null;
  start: () => void;
  stop: () => void;
}

type RecognitionCtor = new () => RecognitionLike;

function ctor(): RecognitionCtor | undefined {
  const w = window as unknown as { SpeechRecognition?: RecognitionCtor; webkitSpeechRecognition?: RecognitionCtor };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition;
}

/** Optional browser speech recognition. Audio is handled by the browser vendor, never by our servers. */
export function useSpeechRecognition(lang: string, onText: (text: string) => void) {
  const [listening, setListening] = useState(false);
  const ref = useRef<RecognitionLike | null>(null);
  const handler = useRef(onText);
  handler.current = onText;
  const Ctor = typeof window === "undefined" ? undefined : ctor();

  const start = useCallback(() => {
    const C = ctor();
    if (!C) return;
    const r = new C();
    r.lang = lang;
    r.interimResults = false;
    r.onresult = (e) => {
      const text = Array.from(e.results, (res) => res[0]?.transcript ?? "").join(" ").trim();
      if (text) handler.current(text);
    };
    r.onend = () => setListening(false);
    r.onerror = () => setListening(false);
    ref.current = r;
    setListening(true);
    r.start();
  }, [lang]);

  const stop = useCallback(() => ref.current?.stop(), []);
  useEffect(() => () => ref.current?.stop(), []);
  return { supported: !!Ctor, listening, start, stop };
}
