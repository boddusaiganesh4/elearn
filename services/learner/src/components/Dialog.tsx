import { useEffect, useId, useLayoutEffect, useRef, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { t } from "../i18n";
import { pushSheet } from "../state/router";

const FOCUSABLE = 'button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])';

/** Closes a panel: its history entry goes with it. `onClose` runs when the entry is left. */
export function closeSheet(onClose: () => void): void {
  if (history.state?.sheet) history.back();
  else onClose();
}

/**
 * Modal dialog: focus moves in, Tab stays inside, Escape closes, focus returns to the opener. With `sheet` it is a panel
 * from the bottom of the screen that the Back button closes too.
 */
export function Dialog({ title, onClose, children, trigger, sheet = false }: { title: string; onClose: () => void; children: ReactNode; trigger?: HTMLElement | null; sheet?: boolean }) {
  const ref = useRef<HTMLDivElement>(null);
  const id = useId();
  const latest = useRef(onClose);
  latest.current = onClose;
  useEffect(() => {
    if (!sheet) return;
    if (!history.state?.sheet) pushSheet();
    const left = () => latest.current();
    window.addEventListener("popstate", left);
    return () => window.removeEventListener("popstate", left);
  }, [sheet]);
  // In the same step as the panel appears, so that a key pressed at once is already the panel's.
  const opener = useRef<HTMLElement | null>(null);
  useLayoutEffect(() => {
    opener.current = trigger ?? (document.activeElement as HTMLElement | null);
    const first = [...(ref.current?.querySelectorAll<HTMLElement>(FOCUSABLE) ?? [])].find((n) => !n.hasAttribute("disabled"));
    first?.focus();
  }, [trigger]);
  useEffect(() => () => opener.current?.focus?.(), [trigger]);
  // A button that goes away (a finished download) takes the focus with it: keep it in the panel, so Escape still works.
  useEffect(() => {
    if (document.activeElement === document.body) ref.current?.focus();
  });

  const onKey = (e: React.KeyboardEvent) => {
    if (e.key === "Escape") {
      e.stopPropagation();
      if (sheet) closeSheet(onClose);
      else onClose();
    }
    if (e.key === "Tab" && ref.current) {
      const items = [...ref.current.querySelectorAll<HTMLElement>(FOCUSABLE)].filter((n) => !n.hasAttribute("disabled"));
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

  return createPortal(
    <div className={sheet ? "scrim scrim-sheet" : "scrim"} onKeyDown={onKey}>
      <div ref={ref} tabIndex={-1} className={sheet ? "dialog sheet" : "dialog"} role="dialog" aria-modal="true" aria-labelledby={id}>
        <h2 id={id}>{title}</h2>
        {children}
        <button type="button" className="link-btn dialog-close" onClick={() => (sheet ? closeSheet(onClose) : onClose())}>
          {t("common.close")}
        </button>
      </div>
    </div>,
    document.body,
  );
}
