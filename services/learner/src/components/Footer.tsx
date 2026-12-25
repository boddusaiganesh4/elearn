/**
 * The bar at the bottom of a phone. It rises in a soft curve around the voice bubble, which sits in the middle.
 * Main pages: Home, Subjects, Progress, You. Inside a chapter: Home, Chapter, Read, Ask.
 */
import { t } from "../i18n";
import { goMain, openTab, type Route } from "../state/router";
import { Icon } from "./Icon";

/** The bubble's own place on a page: in the footer, or small in the top corner of a page for one task. See voice/scene.ts. */
export const Dock = ({ small }: { small?: boolean }) => <span className={small ? "vb-dock small" : "vb-dock"} data-dock aria-hidden="true" />;

interface Item {
  id: string;
  icon: string;
  label: string;
  current: boolean;
  open: () => void;
  count?: number;
}

/** Which main page a page belongs to. */
export const mainOf = (r: Route): string => (r.name === "subject" || r.name === "book" ? "subjects" : r.name === "privacy" ? "settings" : r.name);

export const MAIN_PLACES = [
  { id: "home", to: "/", icon: "home", label: "nav.home" },
  { id: "subjects", to: "/subjects", icon: "subjects", label: "nav.subjects" },
  { id: "progress", to: "/progress", icon: "progress", label: "nav.progress" },
  { id: "settings", to: "/settings", icon: "user", label: "nav.settings" },
] as const;

export function Footer({ route, unseen }: { route: Route; unseen: number }) {
  const id = route.name === "chapter" ? route.chapterId : undefined;
  const tab = route.tab ?? "learn";
  const items: Item[] = id
    ? [
        { id: "home", icon: "home", label: t("nav.home"), current: false, open: () => goMain("/") },
        { id: "learn", icon: "study", label: t("nav.chapter"), current: tab === "learn", open: () => openTab(id, "learn") },
        { id: "read", icon: "chapter", label: t("tab.chapter"), current: tab === "read", open: () => openTab(id, "read") },
        { id: "ask", icon: "ask", label: t("tab.ask"), current: tab === "ask", open: () => openTab(id, "ask"), count: unseen },
      ]
    : MAIN_PLACES.map((p) => ({ id: p.id === "settings" ? "you" : p.id, icon: p.icon, label: t(p.label), current: mainOf(route) === p.id, open: () => goMain(p.to) }));
  const button = (x: Item) => (
    <button key={x.id} type="button" className={`tab-${x.id}`} aria-current={x.current ? "page" : undefined} onClick={x.open}>
      <span className="ic"><Icon name={x.icon} size={24} /></span>
      <span>{x.label}</span>
      {!!x.count && <span className="dot" aria-label={t("ask.new_replies", { n: x.count })}>{x.count}</span>}
    </button>
  );
  return (
    <nav className="footbar" aria-label={t(id ? "tabs.label" : "nav.label")}>
      {items.slice(0, 2).map(button)}
      <Dock />
      {items.slice(2).map(button)}
    </nav>
  );
}
