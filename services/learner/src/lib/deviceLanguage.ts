/**
 * The phone's language setting. A change there changes the app, and a choice made in the app is written there too, so
 * that both places say the same. A choice in the app is never undone by a setting that did not change.
 */
import { Capacitor, registerPlugin } from "@capacitor/core";
import { isLang, type Lang } from "../i18n";

interface AppLanguage {
  get(): Promise<{ language: string }>;
  set(options: { language: string }): Promise<{ applied: boolean }>;
}
let plugin: AppLanguage | undefined;
const phone = (): AppLanguage => (plugin ??= registerPlugin<AppLanguage>("AppLanguage"));

/** The language the phone had when it was last looked at. */
const SEEN = "device-language";
const code = (tag: string): string => tag.slice(0, 2).toLowerCase();

/** The language to change to because the phone's setting changed since it was `seen`; null to leave the app as it is. */
export function followed(device: string, seen: string | null, current: Lang): Lang | null {
  const now = code(device);
  return seen !== null && now !== seen && now !== current && isLang(now) ? now : null;
}

/** Looks at the phone's setting and remembers it. */
export async function phoneChange(current: Lang): Promise<Lang | null> {
  try {
    const device = Capacitor.isNativePlatform() ? (await phone().get()).language : navigator.language;
    const seen = localStorage.getItem(SEEN);
    localStorage.setItem(SEEN, code(device));
    return followed(device, seen, current);
  } catch {
    return null;
  }
}

/** Writes a language chosen in the app into the phone's setting for this app. */
export async function tellPhone(language: Lang): Promise<void> {
  if (!Capacitor.isNativePlatform()) return;
  try {
    // Remembered first: the change must not come back as one made on the phone.
    const before = localStorage.getItem(SEEN);
    localStorage.setItem(SEEN, language);
    const { applied } = await phone().set({ language });
    if (!applied && before !== null) localStorage.setItem(SEEN, before);
  } catch {
    /* the app keeps its own choice */
  }
}
