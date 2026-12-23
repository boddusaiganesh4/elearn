import { Capacitor } from "@capacitor/core";
import { SpeechRecognition } from "@capgo/capacitor-speech-recognition";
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

const native = Capacitor.isNativePlatform();

/**
 * Speech to text, only when the person taps. In a browser the browser's own recognition is used; in the Android app
 * (whose web view has none) the phone's speech service, after asking for the microphone. Our servers never get audio.
 */
export function useSpeechRecognition(lang: string, onText: (text: string) => void) {
  const [listening, setListening] = useState(false);
  const [denied, setDenied] = useState(false);
  const [available, setAvailable] = useState(() => (native ? true : typeof window !== "undefined" && !!ctor()));
  const ref = useRef<RecognitionLike | null>(null);
  const handler = useRef(onText);
  handler.current = onText;

  useEffect(() => {
    if (!native) return;
    let live = true;
    void SpeechRecognition.available()
      .then((r) => live && setAvailable(r.available))
      .catch(() => live && setAvailable(false));
    return () => {
      live = false;
    };
  }, []);

  const startNative = useCallback(async () => {
    const permission = await SpeechRecognition.requestPermissions();
    if (permission.speechRecognition !== "granted") {
      setDenied(true);
      return;
    }
    setDenied(false);
    setListening(true);
    try {
      // popup: Android shows its own listening box, so it is clear when the microphone is on and who is hearing it.
      const result = await SpeechRecognition.start({ language: lang, maxResults: 1, popup: true, partialResults: false });
      const text = result.matches?.[0]?.trim();
      if (text) handler.current(text);
    } finally {
      setListening(false);
    }
  }, [lang]);

  const start = useCallback(() => {
    if (native) {
      // Closing the box or saying nothing rejects: nothing to report, the button is simply ready again.
      void startNative().catch(() => setListening(false));
      return;
    }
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
  }, [lang, startNative]);

  const stop = useCallback(() => {
    if (native) void SpeechRecognition.stop().catch(() => undefined);
    else ref.current?.stop();
  }, []);
  useEffect(() => () => ref.current?.stop(), []);
  return { supported: available, listening, denied, start, stop, noteKey: native ? "ask.mic_note_app" : "ask.mic_note" };
}
