import en from "./en.json";
import hi from "./hi.json";

export type Lang = "en" | "hi";
type Dict = Record<string, string | string[]>;

const dicts: Record<Lang, Dict> = { en: en as Dict, hi: hi as Dict };
let current: Lang = "en";

export function setLang(lang: Lang): void {
  current = lang;
  if (typeof document !== "undefined") document.documentElement.lang = lang;
}

export function getLang(): Lang {
  return current;
}

/** Look up a UI string; falls back to English, then to the key. {name} placeholders are replaced. */
export function t(key: string, vars?: Record<string, string | number>): string {
  const raw = dicts[current][key] ?? dicts.en[key] ?? key;
  const text = Array.isArray(raw) ? raw.join(" ") : raw;
  return vars ? text.replace(/\{(\w+)\}/g, (_, k: string) => String(vars[k] ?? "")) : text;
}

export const allKeys = (lang: Lang): string[] => Object.keys(dicts[lang]).filter((k) => !k.startsWith("_"));
