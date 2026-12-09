import en from "@/i18n/en.json";

export type Key = keyof typeof en;

/** t("key", { n: 3 }) replaces {n}. Studio UI language is English in v1. */
export function t(key: Key, vars: Record<string, string | number> = {}): string {
  return Object.entries(vars).reduce((s, [k, v]) => s.replaceAll(`{${k}}`, String(v)), en[key]);
}
