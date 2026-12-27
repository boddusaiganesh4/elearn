/**
 * Hearing what the student says, in the app language. In the Android app the phone's own recognition is used, on the phone itself
 * where it can do that, so commands work without the internet. In a browser it is the browser's recognition.
 */
import { Capacitor } from "@capacitor/core";
import { SpeechRecognition } from "@capgo/capacitor-speech-recognition";
import { getLang } from "../i18n";

const native = Capacitor.isNativePlatform();
const localesOf = (lang: string): string[] => (lang === "en" ? ["en-IN", "en-US"] : [`${lang}-IN`]);

/** denied: no permission for the microphone. unavailable: this phone cannot do it. silence: nothing was said. network: it needs the internet. */
export type Trouble = "denied" | "unavailable" | "silence" | "network";
export interface Ear {
  onText: (text: string) => void;
  onLevel: (level: number) => void;
  onEnd: (text: string) => void;
  onTrouble: (why: Trouble) => void;
}

interface BrowserRecognition {
  lang: string;
  interimResults: boolean;
  onresult: ((e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
  onend: (() => void) | null;
  onerror: ((e: { error?: string }) => void) | null;
  start: () => void;
  abort: () => void;
}
function browserRecognition(): (new () => BrowserRecognition) | undefined {
  const w = window as unknown as { SpeechRecognition?: new () => BrowserRecognition; webkitSpeechRecognition?: new () => BrowserRecognition };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition;
}

interface Way {
  language: string;
  onDevice: boolean;
}
/** Which kind of recognition this phone has for each language. Asked once it works. */
const ways = new Map<string, Way>();
async function findWay(lang: string): Promise<Way | null> {
  const found = ways.get(lang);
  if (found) return found;
  const locales = localesOf(lang);
  for (const language of locales) {
    const { available } = await SpeechRecognition.isOnDeviceRecognitionAvailable({ language }).catch(() => ({ available: false }));
    if (available) {
      ways.set(lang, { language, onDevice: true });
      return { language, onDevice: true };
    }
  }
  const { available } = await SpeechRecognition.available().catch(() => ({ available: false }));
  return available ? { language: locales[0], onDevice: false } : null;
}

const why = (code: string | undefined): Trouble => (/permission|not-allowed|service-not-allowed|insufficient/i.test(code ?? "") ? "denied" : /network|server/i.test(code ?? "") ? "network" : /no.?match|no-speech|timeout|silence/i.test(code ?? "") ? "silence" : "unavailable");

/** Listens for one sentence. Returns what stops it; nothing is reported after that. */
export function listenOnce(ear: Ear): () => void {
  return native ? onPhone(ear) : inBrowser(ear);
}

function inBrowser(ear: Ear): () => void {
  const C = browserRecognition();
  let live = true;
  const over = (tell: () => void) => {
    if (!live) return;
    live = false;
    tell();
  };
  if (!C) {
    window.setTimeout(() => over(() => ear.onTrouble("unavailable")), 0);
    return () => (live = false);
  }
  const r = new C();
  let text = "";
  r.lang = localesOf(getLang())[0];
  r.interimResults = true;
  r.onresult = (e) => {
    if (!live) return;
    text = Array.from(e.results, (x) => x[0]?.transcript ?? "").join(" ").replace(/\s+/g, " ").trim();
    ear.onLevel(1);
    ear.onText(text);
  };
  r.onerror = (e) => over(() => (text ? ear.onEnd(text) : ear.onTrouble(why(e.error))));
  r.onend = () => over(() => (text ? ear.onEnd(text) : ear.onTrouble("silence")));
  try {
    r.start();
  } catch {
    window.setTimeout(() => over(() => ear.onTrouble("unavailable")), 0);
  }
  return () => {
    live = false;
    r.abort();
  };
}

function onPhone(ear: Ear): () => void {
  let live = true;
  let text = "";
  let trouble: Trouble = "silence";
  const handles: { remove: () => Promise<void> }[] = [];
  const clear = () => handles.splice(0).forEach((h) => void h.remove().catch(() => undefined));
  const over = () => {
    if (!live) return;
    live = false;
    clear();
    if (text) ear.onEnd(text);
    else ear.onTrouble(trouble);
  };
  const run = async () => {
    const permission = await SpeechRecognition.requestPermissions();
    if (permission.speechRecognition !== "granted") {
      trouble = "denied";
      return over();
    }
    const found = await findWay(getLang());
    if (!found) {
      trouble = "unavailable";
      return over();
    }
    if (!live) return;
    const keep = async (h: Promise<{ remove: () => Promise<void> }>) => {
      handles.push(await h);
      if (!live) clear();
    };
    await keep(SpeechRecognition.addListener("partialResults", (e) => {
      const heard = e.matches?.[0]?.trim();
      if (!live || !heard) return;
      text = heard;
      ear.onText(text);
    }));
    await keep(SpeechRecognition.addListener("audioLevel", (e) => live && ear.onLevel(e.level)));
    await keep(SpeechRecognition.addListener("error", (e) => {
      trouble = why(`${e.code} ${e.message}`);
    }));
    // The last words arrive just before this, so the text is complete.
    await keep(SpeechRecognition.addListener("listeningState", (e) => {
      if (e.status === "stopped" || e.state === "stopped") over();
    }));
    if (!live) return;
    await SpeechRecognition.start({ language: found.language, useOnDeviceRecognition: found.onDevice, partialResults: true, popup: false, maxResults: 1 });
  };
  void run().catch((e: unknown) => {
    trouble = why(e instanceof Error ? e.message : "");
    ways.clear();
    over();
  });
  return () => {
    if (!live) return;
    live = false;
    clear();
    void SpeechRecognition.stop().catch(() => undefined);
  };
}
