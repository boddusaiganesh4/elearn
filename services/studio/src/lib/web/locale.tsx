"use client";

/**
 * The language of the signed-out pages. The studio itself is in English; these pages also come in Hindi (auth.hi.json,
 * not yet checked by a native reviewer). Outside a LocaleProvider everything is English.
 */
import { createContext, useCallback, useContext, useEffect, useState } from "react";
import { t, type Key } from "@/i18n";
import hi from "@/i18n/auth.hi.json";

export const LOCALES = [["en", "English (EN)"], ["hi", "हिन्दी (HI)"]] as const;
export type Locale = (typeof LOCALES)[number][0];
const STORE = "studio.lang";

const Ctx = createContext<{ locale: Locale; setLocale: (l: Locale) => void }>({ locale: "en", setLocale: () => undefined });

export function LocaleProvider({ children }: { children: React.ReactNode }) {
  const [locale, set] = useState<Locale>("en");
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- the saved choice is only known in the browser
    if (window.localStorage.getItem(STORE) === "hi") set("hi");
  }, []);
  const setLocale = useCallback((l: Locale) => {
    window.localStorage.setItem(STORE, l);
    set(l);
  }, []);
  return <Ctx.Provider value={{ locale, setLocale }}>{children}</Ctx.Provider>;
}

export const useLocale = () => useContext(Ctx);

export function translate(locale: Locale, key: Key, vars: Record<string, string | number> = {}): string {
  const found = locale === "hi" ? (hi as Partial<Record<Key, string>>)[key] : undefined;
  if (!found) return t(key, vars);
  return Object.entries(vars).reduce((s, [k, v]) => s.replaceAll(`{${k}}`, String(v)), found);
}

export function useT() {
  const { locale } = useContext(Ctx);
  return useCallback((key: Key, vars: Record<string, string | number> = {}) => translate(locale, key, vars), [locale]);
}
