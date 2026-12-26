/**
 * Hash router (plan section 3a). The URL is the source of truth for the page, the chapter tab, the study tool and the
 * selected object, so links, reloads and the Back button work, also offline and from a static host.
 *
 *   #/  #/subjects[/:class]  #/progress  #/settings       the four places of the main footer
 *   #/subject/:classCode  #/book/:classCode/:textbookId   a subject, and the same page at one of its other textbooks;
 *                                             #/class/:key is an old address of Subjects
 *   #/login  #/reset?token=  #/review  #/settings/(account|look|reading|study|language|storage|data|help)  #/privacy
 *   #/chapter/:id[/learn|/read|/ask]          chapter workspace on a tab; no tab is Learn, and /study still works
 *   #/chapter/:id/(map|cards|quiz|glossary|summary|voice|ladder|dialogue|atlas|commons)   a study tool
 *   #/chapter/:id/teacher                     the chat with the teacher, full screen
 *   #/chapter/:id/pages                       the original pages of the book, full screen (query pg: page number)
 *   query: p (paragraph), level, node (mind-map node), b (mind-map branch list), term, m (teacher message), only (cards: saved words)
 *
 * Where Back leads (UI-OVERHAUL-PLAN.md 3.2):
 *   - Home is underneath everything. Subjects, Progress and You sit straight on it.
 *   - On a phone a chapter's own page is underneath Read and Ask, one at a time.
 *   - Anything else goes back to the page it was opened from.
 * Every history entry holds the addresses underneath it, so a page that is already there is stepped back to and never
 * added a second time.
 */
import { sizeClassFor } from "@design/size-classes";
import { useEffect, useRef, useState } from "react";
import { flushSync } from "react-dom";
import { changePage, type Way } from "../lib/motion";

export type RouteName = "home" | "login" | "reset" | "oauth" | "chapter" | "settings" | "privacy" | "progress" | "review" | "subjects" | "subject" | "book";
export type ChapterTab = "learn" | "read" | "ask";
export const TOOLS = ["map", "cards", "quiz", "glossary", "summary", "voice", "ladder", "dialogue", "atlas", "commons", "teacher", "pages"] as const;
export type StudyTool = (typeof TOOLS)[number];
export const SETTINGS_SECTIONS = ["account", "look", "reading", "study", "language", "storage", "data", "help"] as const;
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
      return CLASS_KEY.test(parts[1] ?? "") ? { name: "subjects", classKey: parts[1] } : { name: "home" };
    case "subjects":
      return { name: "subjects", classKey: CLASS_KEY.test(parts[1] ?? "") ? parts[1] : undefined };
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

const inBrowser = typeof window !== "undefined";
const compact = (): boolean => inBrowser && sizeClassFor(window.innerWidth) === "compact";
const address = (to: string): string => `#${to.replace(/^#/, "")}`;
const here = (): string => window.location.hash || "#/";

/** The addresses underneath this entry, the oldest first. A panel's entry repeats the address of its page. */
const trail = (): string[] => (inBrowser && Array.isArray(history.state?.trail) ? (history.state.trail as string[]) : []);
const push = (url: string, more: object = {}) => history.pushState({ trail: [...trail(), here()], ...more }, "", url);
// A panel's history entry that is replaced by a page is no longer a panel.
const put = (url: string) => history.replaceState({ trail: trail() }, "", url);

/** One address can be written in two ways: a chapter without a tab is its Learn page. */
const same = (a: string, b: string): boolean => {
  const plain = (x: string) => {
    const r = parseHash(x);
    return JSON.stringify(r.name === "chapter" && !r.tab ? { ...r, tab: "learn" } : r);
  };
  return a === b || plain(a) === plain(b);
};
const underneath = (to: string): number => trail().findLastIndex((x) => same(x, address(to)));

let shown = { url: "", trail: [] as string[] };
let way: Way = "swap";
const changed = (how: Way): void => {
  way = how;
  shown = { url: here(), trail: trail() };
  window.dispatchEvent(new Event(EVENT));
};

/** Steps through the history. `then` runs on arrival, before anything is drawn. */
let arriving: { how: Way; then?: () => void } | null = null;
function hop(steps: number, how: Way, then?: () => void): void {
  if (steps) {
    arriving = { how, then };
    history.go(steps);
  } else {
    then?.();
    changed(how);
  }
}

if (inBrowser) {
  if (!history.state) history.replaceState({ trail: [] }, "");
  shown = { url: here(), trail: trail() };
  window.addEventListener("popstate", () => {
    const a = arriving;
    arriving = null;
    a?.then?.();
    if (!a && !history.state && here() !== shown.url) return; // a new address, not a step: hashchange follows
    changed(a?.how ?? (trail().length < shown.trail.length ? "back" : "in"));
  });
  // An address that was typed or set by a link knows nothing of the pages before it.
  window.addEventListener("hashchange", () => {
    if (here() === shown.url) return;
    if (!history.state) history.replaceState({ trail: [...shown.trail, shown.url] }, "");
    changed("in");
  });
}

/** Push (default) or replace a hash route. Does nothing if the URL would not change. */
export function navigate(to: string, opts: { replace?: boolean; how?: Way; /** Back returns to this very page. */ direct?: boolean } = {}): void {
  const url = address(to);
  if (url === here()) return;
  if (opts.replace) put(url);
  else {
    const next = parseHash(url);
    const now = parseHash(here());
    // Read or Ask opened from outside a chapter gets the chapter's page underneath. "Open in the chapter" in the daily
    // review does not: there Back returns to the review. Nor does the chat button, which asks to come back to its page.
    if (!opts.direct && compact() && next.name === "chapter" && next.tab && next.tab !== "learn" && !next.tool && now.name !== "review" && now.chapterId !== next.chapterId) push(address(chapterPath(next.chapterId!, "learn")));
    push(url);
  }
  changed(opts.how ?? (opts.replace ? "swap" : "in"));
}

/** A panel gets an entry of its own, so Back closes it. */
export const pushSheet = (): void => {
  push(here(), { sheet: true });
  shown = { url: here(), trail: trail() };
};

/** The address this one was opened from. */
export const openedFrom = (): string | undefined => trail().at(-1);
/** True when the previous history entry is this address, so going there is a step back. */
export const cameFrom = (to: string): boolean => openedFrom() === address(to);

/** Go back if the previous entry is ours, otherwise replace with a fallback (e.g. after opening a deep link). */
export function back(fallback: string, steps = 1): void {
  if (trail().length >= steps) history.go(-steps);
  else navigate(fallback, { replace: true, how: "back" });
}

/** The page above a page, for one that was opened by its address. */
export function parentOf(r: Route): string {
  if (r.name === "chapter") {
    if (r.tool) return chapterPath(r.chapterId!, r.tab);
    return compact() && r.tab && r.tab !== "learn" ? chapterPath(r.chapterId!, "learn") : "/";
  }
  if (r.name === "settings" && r.section) return "/settings";
  if (r.name === "subject" || r.name === "book") return "/subjects";
  return "/";
}

/** Back, for the arrow on the screen and the Android button. */
export function goBack(): void {
  const r = readRoute();
  if (MAIN.includes(here().slice(1))) goMain("/");
  else back(parentOf(r));
}

/** Steps back to a page that is underneath, or opens it. */
export function stepTo(to: string): void {
  const i = underneath(to);
  if (i >= 0) hop(i - trail().length, "back");
  else go(to);
}

/** The places of the main footer. */
const MAIN = ["/", "/subjects", "/progress", "/settings"];

/** Starts the history again with this page, so nothing from before can be reached by going back. */
export function startOver(to: string): void {
  hop(-trail().length, "swap", () => put(address(to)));
}

/** Changing tabs never makes a long trail: Home, and at most one page on it. */
export function goMain(to: string): void {
  const url = address(to);
  if (here() === url && !trail().length) return window.scrollTo({ top: 0 });
  hop(-trail().length, "tab", () => {
    put("#/");
    if (url !== "#/") push(url);
  });
}

/** The tabs of a chapter. On a phone Read and Ask sit on the chapter's page; side by side there is nothing to go back to. */
export function openTab(chapterId: string, tab: ChapterTab): void {
  const to = chapterPath(chapterId, tab);
  const now = parseHash(here());
  if (now.chapterId === chapterId && !now.tool && (now.tab ?? "learn") === tab) return;
  const i = underneath(to);
  if (i >= 0) hop(i - trail().length, "tab");
  else navigate(to, { replace: !(compact() && !now.tool && (now.tab ?? "learn") === "learn"), how: "tab" });
}

/** A plain push; the places of the main footer have their own rule. */
export const go = (to: string): void => (MAIN.includes(to) ? goMain(to) : navigate(to));

const fullScreen = (r: Route) => (r.tool === "map" || r.tool === "teacher" || r.tool === "pages" ? r.tool : "");
/** Pages with the same name share a screen. The textbooks of a subject are tabs of one page. Side by side the tabs, the tools
    and the settings are parts of one page. */
const screenOf = (r: Route): string =>
  [r.name === "book" ? "subject" : r.name, r.chapterId, r.classCode, r.classKey, ...(compact() ? [r.name === "chapter" ? (r.tab ?? "learn") : "", r.tool, r.section] : [fullScreen(r)])].join("|");

export function useRoute(): Route {
  const [route, setRoute] = useState<Route>(readRoute);
  const now = useRef({ route, key: `${trail().length}|${inBrowser ? here() : ""}` });
  useEffect(() => {
    const on = () => {
      const next = readRoute(), from = now.current, key = `${trail().length}|${here()}`;
      now.current = { route: next, key };
      if (JSON.stringify(from.route) === JSON.stringify(next)) return;
      if (screenOf(from.route) === screenOf(next)) setRoute(next);
      else
        changePage({
          way, from: from.key, to: key,
          // Inside a chapter each tab keeps its own place (routes/Chapter.tsx).
          scroll: !(next.name === "chapter" && next.chapterId === from.route.chapterId),
          draw: () => setRoute(next),
          drawNow: () => flushSync(() => setRoute(next)),
        });
    };
    window.addEventListener(EVENT, on);
    return () => window.removeEventListener(EVENT, on);
  }, []);
  return route;
}
