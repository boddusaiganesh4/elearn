import en from "./en.json";
import hi from "./hi.json";
// Telugu and Kannada are files of their own, read only when chosen, so the app is no heavier for everyone else. They are
// assets, not lazy chunks: the build keeps all code in one file (vite.config.ts), and the service worker keeps these too.
import knUrl from "./kn.json?url";
import teUrl from "./te.json?url";

/** The languages of the app. One choice changes menus, chapters and the voice screens. */
export const LANGS = ["en", "hi", "te", "kn"] as const;
export type Lang = (typeof LANGS)[number];

/** Each language in its own script, which is how a person looks for it. */
export const LANG_NAMES: Record<Lang, string> = { en: "English", hi: "हिन्दी", te: "తెలుగు", kn: "ಕನ್ನಡ" };
export const LANG_ENGLISH_NAMES: Record<Lang, string> = { en: "English", hi: "Hindi", te: "Telugu", kn: "Kannada" };

export const isLang = (code: string): code is Lang => (LANGS as readonly string[]).includes(code);

/** The language of a new phone: the phone's own, when the app has it. */
export const phoneLang = (language: string | undefined): Lang => {
  const code = (language ?? "").slice(0, 2).toLowerCase();
  return isLang(code) ? code : "en";
};

type Dict = Record<string, string | string[]>;

const dicts: Partial<Record<Lang, Dict>> = { en: en as Dict, hi: hi as Dict };
const files: Partial<Record<Lang, string>> = { te: teUrl, kn: knUrl };
let current: Lang = "en";

export async function loadLang(lang: Lang): Promise<void> {
  const file = files[lang];
  if (!dicts[lang] && file) dicts[lang] = (await (await fetch(file)).json()) as Dict;
}

export function setLang(lang: Lang): void {
  current = lang;
  if (typeof document !== "undefined") document.documentElement.lang = lang;
}

export function getLang(): Lang {
  return current;
}

/** Look up a UI string; falls back to English, then to the key. {name} placeholders are replaced. */
export function t(key: string, vars?: Record<string, string | number>): string {
  const raw = dicts[current]?.[key] ?? dicts.en?.[key] ?? key;
  const text = Array.isArray(raw) ? raw.join(" ") : raw;
  return vars ? text.replace(/\{(\w+)\}/g, (_, k: string) => String(vars[k] ?? "")) : text;
}

/** A subject's name in the app language. A subject the app has no word for keeps the teacher's name for it. */
export function subjectName(subject: string): string {
  const key = `subject.name.${subject.trim().toLowerCase().replace(/[^a-z0-9]+/g, "_")}`;
  const found = t(key);
  return found === key ? subject : found;
}
