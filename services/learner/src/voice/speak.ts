/**
 * The app's own voice on the voice screens: a voice for the language that is on the phone, never one from the internet.
 * Where there is none, the words still light up in time. With TalkBack on, short announcements are left to TalkBack, so two
 * voices never talk at once.
 */
import { Capacitor } from "@capacitor/core";
import { ScreenReader } from "@capacitor/screen-reader";
import { TextToSpeech } from "@capacitor-community/text-to-speech";
import { getLang } from "../i18n";
import type { Speaker } from "./faces";

const native = Capacitor.isNativePlatform();
const localesOf = (lang: string): string[] => (lang === "en" ? ["en-IN", "en-US", "en-GB"] : [`${lang}-IN`]);
/** One voice for both people of a lesson, a little higher for the teacher. Only heard when a recording is missing. */
const PITCH: Record<Speaker, number> = { teacher: 1.08, student: 0.92 };

export interface SayOptions {
  rate?: number;
  /** The language of the words. The app language when not said. */
  lang?: string;
  who?: Speaker;
  /** The text of a chapter, not an announcement: always spoken by this voice. */
  story?: boolean;
  /** How many words have been spoken so far. */
  onWord?: (count: number) => void;
  onDone?: () => void;
}

/** Which word a place in the text belongs to. */
export function wordAt(starts: number[], charIndex: number): number {
  let i = 0;
  while (i + 1 < starts.length && starts[i + 1] <= charIndex) i++;
  return i;
}

export class AppVoice {
  /** 1 at the start of each word, falling to 0: what the waves follow, since the phone's voice has no levels to read. */
  pulse = 0;
  private turn = 0;
  private timer = 0;
  /** The phone's voice for each language, once it has said it has one. */
  private voices = new Map<string, string>();
  private reader = false;
  private starts: number[] = [];
  private onRange: ((charIndex: number) => void) | null = null;

  /** `announce` puts a sentence where a screen reader picks it up. */
  constructor(private announce: (text: string) => void) {
    if (native) {
      void TextToSpeech.addListener("onRangeStart", (e) => this.onRange?.(e.start)).catch(() => undefined);
      void ScreenReader.isEnabled().then((r) => (this.reader = r.value)).catch(() => undefined);
      void ScreenReader.addListener("stateChange", (r) => (this.reader = r.value)).catch(() => undefined);
    } else if (typeof speechSynthesis !== "undefined") speechSynthesis.getVoices(); // the list arrives a little later
  }

  hush(): void {
    this.turn++;
    clearTimeout(this.timer);
    this.pulse = 0;
    this.onRange = null;
    if (native) void TextToSpeech.stop().catch(() => undefined);
    else if (typeof speechSynthesis !== "undefined") speechSynthesis.cancel();
  }

  say(text: string, options: SayOptions = {}): void {
    this.hush();
    const mine = this.turn;
    const { rate = 1, onWord, onDone, who, story, lang = getLang() } = options;
    const words = [...text.matchAll(/\S+/g)];
    this.starts = words.map((w) => w.index);
    const live = () => mine === this.turn;
    const finish = () => {
      if (!live()) return;
      this.turn++;
      clearTimeout(this.timer);
      this.onRange = null;
      onWord?.(words.length);
      onDone?.();
    };
    const hit = (i: number) => {
      if (!live()) return;
      this.pulse = 1;
      onWord?.(i + 1);
    };
    /** Lights the words in time. `then` runs after the last one. */
    const paced = (i: number, then: () => void) => {
      if (!live()) return;
      if (i >= words.length) return then();
      hit(i);
      this.timer = window.setTimeout(() => paced(i + 1, then), (110 + words[i][0].length * 48) / rate);
    };
    const silent = () => paced(0, finish);

    if (this.reader && !story) {
      this.announce(text);
      return silent();
    }
    if (native) void this.sayNative(text, lang, rate, who, { live, finish, hit, paced, silent });
    else this.sayInBrowser(text, lang, rate, who, { live, finish, hit, silent });
  }

  private async sayNative(text: string, lang: string, rate: number, who: Speaker | undefined, t: { live: () => boolean; finish: () => void; hit: (i: number) => void; paced: (i: number, then: () => void) => void; silent: () => void }): Promise<void> {
    let locale = this.voices.get(lang);
    if (!locale) {
      for (const candidate of localesOf(lang)) {
        const ok = await TextToSpeech.isLanguageSupported({ lang: candidate }).then((r) => r.supported).catch(() => false);
        if (ok) {
          locale = candidate;
          break;
        }
      }
      // Right after the app starts the phone's voice may not be ready yet: a "no" is asked again next time.
      if (locale) this.voices.set(lang, locale);
      if (!t.live()) return;
      if (!locale) return t.silent();
    }
    // Some voices never say which word they are at. Then the words are lit by the clock.
    let told = false;
    this.onRange = (at) => {
      if (!told) {
        told = true;
        clearTimeout(this.timer);
        this.timer = window.setTimeout(t.finish, 20_000 + text.length * 200);
      }
      t.hit(wordAt(this.starts, at));
    };
    this.timer = window.setTimeout(() => !told && t.paced(0, () => (this.timer = window.setTimeout(t.finish, 8000 + text.length * 60))), 700);
    TextToSpeech.speak({ text, lang: locale, rate, pitch: who ? PITCH[who] : 1 }).then(t.finish, () => t.live() && t.silent());
  }

  private sayInBrowser(text: string, lang: string, rate: number, who: Speaker | undefined, t: { live: () => boolean; finish: () => void; hit: (i: number) => void; silent: () => void }): void {
    if (typeof speechSynthesis === "undefined") return t.silent();
    const local = speechSynthesis.getVoices().filter((v) => v.localService && v.lang.toLowerCase().startsWith(lang));
    const voice = local.find((v) => /IN$/i.test(v.lang)) ?? local.find((v) => /US$/i.test(v.lang)) ?? local[0];
    if (!voice) return t.silent();
    let started = false;
    const u = new SpeechSynthesisUtterance(text);
    Object.assign(u, { voice, lang: voice.lang, rate, pitch: who ? PITCH[who] : 1 });
    u.onstart = () => {
      started = true;
      this.pulse = Math.max(this.pulse, 0.4);
    };
    u.onboundary = (e) => {
      if (e.name && e.name !== "word") return;
      started = true;
      t.hit(wordAt(this.starts, e.charIndex));
    };
    u.onend = u.onerror = () => t.finish();
    this.timer = window.setTimeout(() => {
      if (!t.live()) return;
      speechSynthesis.speak(u);
      this.timer = window.setTimeout(() => {
        if (!t.live() || started) return;
        u.onend = u.onerror = null;
        speechSynthesis.cancel();
        t.silent();
      }, 2500);
    }, 45);
  }
}
