/**
 * Reading text aloud. A browser has speechSynthesis; the Android app's web view does not, so there the phone's own
 * text-to-speech engine is used.
 */
import { Capacitor } from "@capacitor/core";
import { TextToSpeech } from "@capacitor-community/text-to-speech";

const native = Capacitor.isNativePlatform();
const locale = (lang: string): string => (lang.includes("-") ? lang : `${lang}-IN`);

/** Languages the phone said it cannot speak. Unknown ones are tried. */
const missing = new Set<string>();

/** Asks the phone once, early, so `hasVoice` can answer without waiting. */
export function checkVoices(langs: string[] = ["en", "hi", "te", "kn"]): void {
  if (!native) return;
  for (const lang of langs) {
    void TextToSpeech.isLanguageSupported({ lang: locale(lang) })
      .then(({ supported }) => (supported ? missing.delete(lang) : missing.add(lang)))
      .catch(() => undefined);
  }
}

export function hasVoice(lang: string): boolean {
  if (native) return !missing.has(lang);
  if (typeof speechSynthesis === "undefined") return false;
  return speechSynthesis.getVoices().some((v) => v.lang.toLowerCase().startsWith(lang.toLowerCase()));
}

/** True only when it is certain nothing can be read aloud, so a button for it is better not shown. */
export function knownSilent(lang: string): boolean {
  if (native) return missing.has(lang);
  if (typeof speechSynthesis === "undefined") return true;
  // A browser lists its voices a little after the page opens; an empty list means "not known yet".
  return speechSynthesis.getVoices().length > 0 && !hasVoice(lang);
}

/** Which call is current: a stopped or replaced utterance must not report back. */
let turn = 0;

/** Speaks `text`. False when there is no voice for the language. `onFail` runs if the phone could not speak it after all. */
export function speakAloud(text: string, lang: string, rate: number, onEnd?: () => void, onFail?: () => void): boolean {
  if (!hasVoice(lang)) return false;
  const mine = ++turn;
  if (native) {
    void TextToSpeech.speak({ text, lang: locale(lang), rate })
      .then(() => mine === turn && onEnd?.())
      .catch(() => mine === turn && (onFail ?? onEnd)?.());
    return true;
  }
  const u = new SpeechSynthesisUtterance(text);
  u.lang = lang;
  u.rate = rate;
  u.onend = () => onEnd?.();
  u.onerror = () => onEnd?.();
  speechSynthesis.cancel();
  speechSynthesis.speak(u);
  return true;
}

export function stopSpeaking(): void {
  turn++;
  if (native) void TextToSpeech.stop().catch(() => undefined);
  else if (typeof speechSynthesis !== "undefined") speechSynthesis.cancel();
}
