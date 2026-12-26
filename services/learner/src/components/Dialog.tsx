import { useEffect, useId, useLayoutEffect, useRef, type CSSProperties, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { t } from "../i18n";
import { pushSheet } from "../state/router";
import { Dock } from "./Footer";
import { Icon } from "./Icon";

const FOCUSABLE = 'button, summary, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])';
/** What can take the focus now: not what is switched off, or inside a part that is folded. */
const stops = (el: HTMLElement | null): HTMLElement[] =>
  [...(el?.querySelectorAll<HTMLElement>(FOCUSABLE) ?? [])].filter((n) => !n.hasAttribute("disabled") && (n.tagName === "SUMMARY" || !n.closest("details:not([open])")));

/** What opened the last panel. */
let before: HTMLElement | null = null;

/** Closes a panel: its history entry goes with it. `onClose` runs when the entry is left. */
export function closeSheet(onClose: () => void, then?: () => void): void {
  const after = () => then && requestAnimationFrame(() => requestAnimationFrame(then));
  if (history.state?.sheet) {
    window.addEventListener("popstate", after, { once: true });
    history.back();
  } else {
    onClose();
    after();
  }
}

/**
 * Modal dialog: focus moves in, Tab stays inside, Escape closes, focus returns to the opener. With `sheet` it is a panel
 * from the bottom of the screen that the Back button closes too. A `room` is a sheet that fills a phone, in the colours given.
 * With `pop` it is a small panel hung at that place, which Back and a tap outside close too.
 */
export function Dialog({ title, onClose, children, trigger, room, low, pop, sheet = !!room }: { pop?: CSSProperties; /** Drawn as a sheet, but only its own buttons close it: a question the app asks by itself. */ low?: boolean; title: string; onClose: () => void; children: ReactNode; trigger?: HTMLElement | null; sheet?: boolean; room?: CSSProperties }) {
  const ref = useRef<HTMLDivElement>(null);
  const id = useId();
  const latest = useRef(onClose);
  latest.current = onClose;
  /** The Back button closes it: its own history entry goes when it does. */
  const backs = sheet || !!pop;
  const shut = () => (backs ? closeSheet(onClose) : onClose());
  useEffect(() => {
    if (!backs) return;
    if (!history.state?.sheet) pushSheet();
    const left = () => latest.current();
    window.addEventListener("popstate", left);
    return () => window.removeEventListener("popstate", left);
  }, [backs]);
  // In the same step as the panel appears, so that a key pressed at once is already the panel's.
  const opener = useRef<HTMLElement | null>(null);
  useLayoutEffect(() => {
    // Opened from another panel, which is gone now: what opened that one.
    opener.current = trigger ?? (document.activeElement === document.body ? before : (document.activeElement as HTMLElement | null));
    before = opener.current;
    stops(ref.current)[0]?.focus();
  }, [trigger]);
  useEffect(() => () => {
    // Not out of a panel that took the place of this one.
    const next = document.querySelector(".scrim");
    if (!next || next.contains(opener.current)) opener.current?.focus?.();
  }, [trigger]);
  // A button that goes away (a finished download) or is switched off (the last sentence) takes the focus with it: keep it in
  // the panel, so Escape still works.
  useEffect(() => {
    if (document.activeElement?.matches("body, :disabled")) ref.current?.focus();
  });

  const onKey = (e: React.KeyboardEvent | KeyboardEvent) => {
    if (e.key === "Escape") {
      e.stopPropagation();
      shut();
    }
    if (e.key === "Tab" && ref.current) {
      const items = stops(ref.current);
      if (!items.length) return;
      const firstEl = items[0];
      const lastEl = items[items.length - 1];
      if (e.shiftKey && document.activeElement === firstEl) {
        e.preventDefault();
        lastEl.focus();
      } else if (!e.shiftKey && document.activeElement === lastEl) {
        e.preventDefault();
        firstEl.focus();
      }
    }
  };

  // The same button can be inside something that is drawn again without the panel (the password form). Then the next key
  // goes to the page, so the panel takes it from there.
  const keys = useRef(onKey);
  keys.current = onKey;
  useEffect(() => {
    const lost = (e: KeyboardEvent) => {
      if (e.target !== document.body) return;
      ref.current?.focus();
      keys.current(e);
    };
    document.addEventListener("keydown", lost);
    return () => document.removeEventListener("keydown", lost);
  }, []);

  return createPortal(
    <div className={`scrim${room ? " scrim-room" : pop ? " scrim-pop" : sheet || low ? " scrim-sheet" : ""}`} onKeyDown={onKey} onClick={(e) => pop && e.target === e.currentTarget && shut()}>
      <div ref={ref} tabIndex={-1} className={`dialog${room ? " room look" : pop ? " pop" : sheet || low ? " sheet" : ""}`} style={room ?? pop} role="dialog" aria-modal="true" aria-labelledby={id}>
        <header><h2 id={id}>{title}</h2>{room && <Dock small />}</header>
        <div className="dialog-in">{children}</div>
        {/* Last, so that the first thing in the panel gets the focus; it is drawn in the top corner. */}
        <button type="button" className="icon-btn ghost dialog-close" aria-label={t("common.close")} onClick={shut}>
          <Icon name={room ? "back" : "close"} />
        </button>
      </div>
    </div>,
    document.body,
  );
}
