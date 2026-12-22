/**
 * Hash router (plan section 3a). The URL is the source of truth for the page, the chapter tab, the study tool and the
 * selected object, so links, reloads and the Back button work, also offline and from a static host.
 *
 *   #/  #/login  #/reset?token=  #/progress  #/review  #/settings[/reading|/study|/language|/storage|/data]  #/privacy
 *   #/chapter/:id[/read|/ask|/study]          chapter workspace on a tab
 *   #/chapter/:id/(map|cards|quiz|glossary|summary|voice|ladder|dialogue|atlas|commons)   a study tool
 *   query: p (paragraph), level, node (mind-map node), term
 *
 * Tab switches replace the history entry; opening something pushes one (plan 3a.3).
 */
import { useEffect, useState } from "react";
import { flushSync } from "react-dom";

export type RouteName = "home" | "login" | "reset" | "oauth" | "chapter" | "settings" | "privacy" | "progress" | "review";
export type ChapterTab = "read" | "ask" | "study";
export const TOOLS = ["map", "cards", "quiz", "glossary", "summary", "voice", "ladder", "dialogue", "atlas", "commons"] as const;
export type StudyTool = (typeof TOOLS)[number];
export const SETTINGS_SECTIONS = ["account", "reading", "study", "language", "storage", "data"] as const;
export type SettingsSection = (typeof SETTINGS_SECTIONS)[number];

export interface Route {
  name: RouteName;
  chapterId?: string;
  /** Password-reset token from an emailed link (#/reset?token=…). */
  token?: string;
  /** The way back from Google or Microsoft on the web (#/oauth?code=… or ?error=…). */
  query?: string;
  tab?: ChapterTab;
  tool?: StudyTool;
  section?: SettingsSection;
  paragraph?: string;
  level?: "source" | "standard" | "simple";
  node?: string;
  term?: string;
}

/** Old ?view= values from earlier links and the studio preview. */
const LEGACY_VIEWS: Record<string, StudyTool> = {
  mindmap: "map", flashcards: "cards", quiz: "quiz", terms: "glossary", summary: "summary", voice: "voice",
  ladder: "ladder", dialogue: "dialogue", atlas: "atlas", commons: "commons",
};

const ID = /^[A-Za-z0-9_-]{1,64}$/;
const SLUG = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const id = (v: string | null): string | undefined => (v && ID.test(v) ? v : undefined);

export function parseHash(hash: string): Route {
  const [path, query = ""] = hash.replace(/^#/, "").split("?");
  const q = new URLSearchParams(query);
  const parts = path.split("/").filter(Boolean);
  switch (parts[0]) {
    case "login":
    case "join": // old class-code links now open sign-in
      return { name: "login" };
    case "reset": {
      const token = q.get("token") ?? "";
      return { name: "reset", token: /^[A-Za-z0-9_-]{20,200}$/.test(token) ? token : undefined };
    }
    case "oauth":
      return { name: "oauth", query };
    case "settings": {
      const s = parts[1] as SettingsSection | undefined;
      return { name: "settings", section: s && SETTINGS_SECTIONS.includes(s) ? s : undefined };
    }
    case "privacy":
      return { name: "privacy" };
    case "progress":
      return { name: "progress" };
    case "review":
      return { name: "review" };
    case "chapter": {
      if (!parts[1] || !SLUG.test(parts[1]) || parts[1].length > 64) return { name: "home" };
      const r: Route = { name: "chapter", chapterId: parts[1] };
      const seg = parts[2];
      if (seg === "read" || seg === "ask" || seg === "study") r.tab = seg;
      else if (seg && (TOOLS as readonly string[]).includes(seg)) {
        r.tab = "study";
        r.tool = seg as StudyTool;
      }
      const legacy = q.get("view");
      if (!r.tool && legacy && LEGACY_VIEWS[legacy]) {
        r.tab = "study";
        r.tool = LEGACY_VIEWS[legacy];
      }
      const level = q.get("level");
      if (level === "source" || level === "standard" || level === "simple") r.level = level;
      r.paragraph = id(q.get("p"));
      r.node = id(q.get("node"));
      r.term = id(q.get("term"));
      return r;
    }
    default:
      return { name: "home" };
  }
}

/** Builds a chapter path. Undefined params are left out. */
export function chapterPath(chapterId: string, seg?: ChapterTab | StudyTool, params: Record<string, string | undefined> = {}): string {
  const q = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) if (v) q.set(k, v);
  const qs = q.toString();
  return `/chapter/${chapterId}${seg ? `/${seg}` : ""}${qs ? `?${qs}` : ""}`;
}

const EVENT = "alp:route";

function readRoute(): Route {
  const route = parseHash(window.location.hash);
  if (route.name === "home" && window.location.pathname.endsWith("/join")) return { name: "login" };
  return route;
}

const depth = (): number => (typeof history !== "undefined" && typeof history.state?.alp === "number" ? history.state.alp : 0);

/** Push (default) or replace a hash route. Does nothing if the URL would not change. */
export function navigate(to: string, opts: { replace?: boolean } = {}): void {
  const url = `#${to.replace(/^#/, "")}`;
  if (url === window.location.hash) return;
  if (opts.replace) history.replaceState({ ...(history.state ?? {}), alp: depth() }, "", url);
  else history.pushState({ alp: depth() + 1 }, "", url);
  window.dispatchEvent(new Event(EVENT));
}

/** Go back if the previous entry is ours, otherwise replace with a fallback (e.g. after opening a deep link). */
export function back(fallback: string): void {
  if (depth() > 0) history.back();
  else navigate(fallback, { replace: true });
}

/** Kept for existing callers: a plain push. */
export const go = (to: string): void => navigate(to);

const bigChange = (a: Route, b: Route) => a.name !== b.name || a.chapterId !== b.chapterId || (a.tool === "map") !== (b.tool === "map");

export function useRoute(): Route {
  const [route, setRoute] = useState<Route>(readRoute);
  useEffect(() => {
    const on = () => {
      const next = readRoute();
      setRoute((prev) => {
        if (JSON.stringify(prev) === JSON.stringify(next)) return prev;
        return next;
      });
    };
    const onWithTransition = () => {
      const next = readRoute();
      const doc = document as Document & { startViewTransition?: (cb: () => void) => unknown };
      const calm = document.documentElement.dataset.motion === "calm" || window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
      if (doc.startViewTransition && !calm && bigChange(route, next)) doc.startViewTransition(() => flushSync(on));
      else on();
    };
    window.addEventListener(EVENT, onWithTransition);
    window.addEventListener("popstate", on);
    window.addEventListener("hashchange", on);
    return () => {
      window.removeEventListener(EVENT, onWithTransition);
      window.removeEventListener("popstate", on);
      window.removeEventListener("hashchange", on);
    };
  }, [route]);
  return route;
}
