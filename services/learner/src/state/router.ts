/**
 * Hash router (plan section 3a). The URL is the source of truth for the page, the chapter tab, the study tool and the
 * selected object, so links, reloads and the Back button work, also offline and from a static host.
 *
 *   #/class/:key  #/subject/:classCode  #/book/:classCode/:textbookId   the library
 *   #/  #/login  #/reset?token=  #/progress  #/review  #/settings[/look|/reading|/study|/language|/storage|/data]  #/privacy
 *   #/chapter/:id[/learn|/read|/ask]          chapter workspace on a tab; no tab is Learn, and /study still works
 *   #/chapter/:id/(map|cards|quiz|glossary|summary|voice|ladder|dialogue|atlas|commons)   a study tool
 *   #/chapter/:id/teacher                     the chat with the teacher, full screen
 *   #/chapter/:id/pages                       the original pages of the book, full screen (query pg: page number)
 *   query: p (paragraph), level, node (mind-map node), b (mind-map branch list), term, m (teacher message), only (cards: saved words)
 *
 * Tab switches replace the history entry; opening something pushes one (plan 3a.3). Each pushed entry remembers the
 * address it was opened from, so "go to Learn" can step back to it instead of adding a second copy.
 */
import { useEffect, useState } from "react";
import { flushSync } from "react-dom";

export type RouteName = "home" | "login" | "reset" | "oauth" | "chapter" | "settings" | "privacy" | "progress" | "review" | "class" | "subject" | "book";
export type ChapterTab = "learn" | "read" | "ask";
export const TOOLS = ["map", "cards", "quiz", "glossary", "summary", "voice", "ladder", "dialogue", "atlas", "commons", "teacher", "pages"] as const;
export type StudyTool = (typeof TOOLS)[number];
export const SETTINGS_SECTIONS = ["account", "look", "reading", "study", "language", "storage", "data"] as const;
export type SettingsSection = (typeof SETTINGS_SECTIONS)[number];

export interface Route {
  name: RouteName;
  chapterId?: string;
  /** A grade and section, or a class code (see lib/library groupKey). */
  classKey?: string;
  classCode?: string;
  bookId?: string;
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
  /** The mind-map branch whose topics are listed. */
  branch?: string;
  term?: string;
  /** Flashcards: only the cards of the saved words. */
  only?: "saved" | "practise";
  /** The message to open the teacher chat at. */
  message?: string;
  /** The book page open in the original-page viewer. */
  page?: string;
}

/** Old ?view= values from earlier links and the studio preview. */
const LEGACY_VIEWS: Record<string, StudyTool> = {
  mindmap: "map", flashcards: "cards", quiz: "quiz", terms: "glossary", summary: "summary", voice: "voice",
  ladder: "ladder", dialogue: "dialogue", atlas: "atlas", commons: "commons",
};

const ID = /^[A-Za-z0-9_-]{1,64}$/;
const SLUG = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
/** A section may be written in any script, so the key can hold percent escapes. */
const CLASS_KEY = /^[A-Za-z0-9%._~!*'()-]{1,160}$/;
const CODE = /^[A-Z0-9]{4,12}$/;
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
    case "class":
      return CLASS_KEY.test(parts[1] ?? "") ? { name: "class", classKey: parts[1] } : { name: "home" };
    case "subject":
      return CODE.test(parts[1] ?? "") ? { name: "subject", classCode: parts[1] } : { name: "home" };
    case "book":
      return CODE.test(parts[1] ?? "") && (parts[2] === "_other" || SLUG.test(parts[2] ?? "")) ? { name: "book", classCode: parts[1], bookId: parts[2] } : { name: "home" };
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
      if (seg === "learn" || seg === "read" || seg === "ask") r.tab = seg;
      else if (seg === "study") r.tab = "learn";
      else if (seg && (TOOLS as readonly string[]).includes(seg)) {
        // The teacher chat belongs to Ask and the book pages to Read, so going back lands there.
        r.tab = seg === "teacher" ? "ask" : seg === "pages" ? "read" : "learn";
        r.tool = seg as StudyTool;
      }
      const legacy = q.get("view");
      if (!r.tool && legacy && LEGACY_VIEWS[legacy]) {
        r.tab = "learn";
        r.tool = LEGACY_VIEWS[legacy];
      }
      const level = q.get("level");
      if (level === "source" || level === "standard" || level === "simple") r.level = level;
      r.paragraph = id(q.get("p"));
      r.node = id(q.get("node"));
      r.branch = id(q.get("b"));
      const only = q.get("only");
      if (only === "saved" || only === "practise") r.only = only;
      r.term = id(q.get("term"));
      r.message = id(q.get("m"));
      r.page = id(q.get("pg"));
      // A link to a paragraph or a reading level is a link into the text.
      if (!r.tab && (r.paragraph || r.level)) r.tab = "read";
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
  if (opts.replace) {
    // A panel's history entry that is replaced by a page is no longer a panel.
    const { sheet: _sheet, ...state } = history.state ?? {};
    history.replaceState({ ...state, alp: depth() }, "", url);
  } else history.pushState({ alp: depth() + 1, from: window.location.hash }, "", url);
  window.dispatchEvent(new Event(EVENT));
}

/** True when the previous history entry is this address, so going there is a step back. */
export const cameFrom = (to: string): boolean => history.state?.from === `#${to.replace(/^#/, "")}`;

/** Go back if the previous entry is ours, otherwise replace with a fallback (e.g. after opening a deep link). */
export function back(fallback: string, steps = 1): void {
  if (depth() >= steps) history.go(-steps);
  else navigate(fallback, { replace: true });
}

/** Kept for existing callers: a plain push. */
export const go = (to: string): void => navigate(to);

const fullScreen = (r: Route) => (r.tool === "map" || r.tool === "teacher" || r.tool === "pages" ? r.tool : undefined);
const bigChange = (a: Route, b: Route) => a.name !== b.name || a.chapterId !== b.chapterId || a.classKey !== b.classKey || a.classCode !== b.classCode || a.bookId !== b.bookId || fullScreen(a) !== fullScreen(b);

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
