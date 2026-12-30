"use client";

import { createContext, useCallback, useContext, useEffect, useId, useLayoutEffect, useRef, useState, type CSSProperties } from "react";
import Link from "next/link";
import { createPortal } from "react-dom";
import { t } from "@/i18n";

// ---------------------------------------------------------------- modal dialog

/**
 * A modal on the native <dialog> element (W3C technique H102): the browser moves focus in, keeps it inside, closes on
 * Escape and returns focus to the button that opened it. Labelled by its heading.
 */
export function Modal({ open, onClose, title, description, children, footer, size = "md", busy = false }: {
  open: boolean;
  onClose: () => void;
  title: string;
  description?: React.ReactNode;
  children?: React.ReactNode;
  footer?: React.ReactNode;
  size?: "sm" | "md" | "lg" | "xl";
  /** While true, Escape and the close button are ignored (an action is running). */
  busy?: boolean;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const id = useId();
  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) d.showModal();
    if (!open && d.open) d.close();
  }, [open]);
  // Callers that unmount the dialog to close it: close() first (before the node leaves), so focus returns to the opener.
  useLayoutEffect(() => {
    const d = ref.current;
    return () => d?.close();
  }, []);
  return (
    <dialog
      ref={ref}
      className={`modal modal-${size}`}
      aria-labelledby={`${id}-t`}
      aria-describedby={description ? `${id}-d` : undefined}
      onCancel={(e) => { e.preventDefault(); if (!busy) onClose(); }}
      onClick={(e) => { if (e.target === ref.current && !busy) onClose(); }}
    >
      {open && (
        <div className="modal-body">
          <header className="modal-head">
            <h2 id={`${id}-t`}>{title}</h2>
            <button type="button" className="icon-btn" aria-label={t("close")} disabled={busy} onClick={onClose}>
              <svg width="20" height="20" viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" stroke="currentColor" strokeWidth="2" strokeLinecap="round" /></svg>
            </button>
          </header>
          {description && <div id={`${id}-d`} className="modal-desc">{description}</div>}
          <div className="modal-content">{children}</div>
          {footer && <footer className="modal-foot">{footer}</footer>}
        </div>
      )}
    </dialog>
  );
}

// ---------------------------------------------------------------- menu button (WAI-ARIA APG)

export type MenuItem = { label: string; onSelect: () => void; danger?: boolean; disabled?: boolean; separatorBefore?: boolean };

/**
 * Action menu per the APG menu button pattern: Enter, Space or Down opens on the first item, Up on the last;
 * arrows, Home and End move; Escape closes and returns focus; Tab closes. Positioned fixed so table scrolling cannot clip it.
 */
export function MenuButton({ label, items, children, className = "icon-btn" }: { label: string; items: MenuItem[]; children?: React.ReactNode; className?: string }) {
  const [open, setOpen] = useState(false);
  const [pos, setPos] = useState<{ top: number; left: number } | null>(null);
  const btn = useRef<HTMLButtonElement>(null);
  const menu = useRef<HTMLDivElement>(null);
  const firstFocus = useRef<"first" | "last">("first");
  const id = useId();

  const enabled = () => Array.from(menu.current?.querySelectorAll<HTMLButtonElement>('[role="menuitem"]:not([disabled])') ?? []);
  const close = useCallback((refocus = true) => {
    setOpen(false);
    if (refocus) btn.current?.focus();
  }, []);

  const openAt = (where: "first" | "last") => {
    firstFocus.current = where;
    setOpen(true);
  };

  useLayoutEffect(() => {
    if (!open || !btn.current) return;
    const r = btn.current.getBoundingClientRect();
    const width = 240;
    const height = (menu.current?.offsetHeight ?? 200) + 8;
    const below = r.bottom + height < window.innerHeight;
    setPos({ top: below ? r.bottom + 4 : Math.max(8, r.top - height), left: Math.max(8, Math.min(window.innerWidth - width - 8, r.right - width)) });
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const items = enabled();
    (firstFocus.current === "first" ? items[0] : items[items.length - 1])?.focus();
    const away = (e: PointerEvent) => {
      if (!menu.current?.contains(e.target as Node) && !btn.current?.contains(e.target as Node)) close(false);
    };
    const shut = () => close(false);
    document.addEventListener("pointerdown", away);
    window.addEventListener("resize", shut);
    window.addEventListener("scroll", shut, true);
    return () => {
      document.removeEventListener("pointerdown", away);
      window.removeEventListener("resize", shut);
      window.removeEventListener("scroll", shut, true);
    };
  }, [open, close]);

  const onMenuKey = (e: React.KeyboardEvent) => {
    const items = enabled();
    const i = items.indexOf(document.activeElement as HTMLButtonElement);
    const go = (n: number) => { e.preventDefault(); items[(n + items.length) % items.length]?.focus(); };
    if (e.key === "ArrowDown") go(i + 1);
    else if (e.key === "ArrowUp") go(i - 1);
    else if (e.key === "Home") go(0);
    else if (e.key === "End") go(items.length - 1);
    else if (e.key === "Escape") { e.preventDefault(); close(); }
    else if (e.key === "Tab") close(false);
    else if (e.key.length === 1 && /\S/.test(e.key)) {
      // Type-ahead: the next item starting with the typed letter.
      const k = e.key.toLowerCase();
      const next = [...items.slice(i + 1), ...items.slice(0, i + 1)].find((b) => b.textContent?.trim().toLowerCase().startsWith(k));
      if (next) { e.preventDefault(); next.focus(); }
    }
  };

  return (
    <>
      <button
        ref={btn}
        type="button"
        className={className}
        aria-label={label}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={open ? `${id}-m` : undefined}
        onClick={() => (open ? close() : openAt("first"))}
        onKeyDown={(e) => {
          if (e.key === "ArrowDown") { e.preventDefault(); openAt("first"); }
          if (e.key === "ArrowUp") { e.preventDefault(); openAt("last"); }
        }}
      >
        {children ?? (
          <svg width="20" height="20" viewBox="0 0 24 24" aria-hidden="true"><circle cx="5" cy="12" r="1.8" fill="currentColor" /><circle cx="12" cy="12" r="1.8" fill="currentColor" /><circle cx="19" cy="12" r="1.8" fill="currentColor" /></svg>
        )}
      </button>
      {open && (
        <div
          ref={menu}
          id={`${id}-m`}
          role="menu"
          aria-label={label}
          className="menu"
          style={pos ? { top: pos.top, left: pos.left } : { visibility: "hidden" }}
          onKeyDown={onMenuKey}
        >
          {items.map((it) => (
            <div key={it.label} role="none">
              {it.separatorBefore && <div role="separator" className="menu-sep" />}
              <button
                type="button"
                role="menuitem"
                tabIndex={-1}
                disabled={it.disabled}
                className={it.danger ? "danger-text" : undefined}
                onClick={() => { close(); it.onSelect(); }}
              >
                {it.label}
              </button>
            </div>
          ))}
        </div>
      )}
    </>
  );
}

// ---------------------------------------------------------------- toasts

type Toast = { id: number; text: string; tone: "ok" | "error" };
const ToastContext = createContext<(text: string, tone?: Toast["tone"]) => void>(() => undefined);
export const useToast = () => useContext(ToastContext);

/**
 * Status messages (WCAG 4.1.3) that never take focus. Success messages close by themselves after a while (paused while
 * the pointer or focus is on them); errors stay until dismissed.
 */
export function ToastProvider({ children }: { children: React.ReactNode }) {
  const [toasts, setToasts] = useState<Toast[]>([]);
  const next = useRef(1);
  const show = useCallback((text: string, tone: Toast["tone"] = "ok") => {
    setToasts((all) => [...all.slice(-3), { id: next.current++, text, tone }]);
  }, []);
  const dismiss = useCallback((id: number) => setToasts((all) => all.filter((x) => x.id !== id)), []);
  return (
    <ToastContext.Provider value={show}>
      {children}
      <div className="toasts" role="status" aria-live="polite" aria-relevant="additions">
        {toasts.map((x) => <ToastView key={x.id} toast={x} onDismiss={() => dismiss(x.id)} />)}
      </div>
    </ToastContext.Provider>
  );
}

function ToastView({ toast, onDismiss }: { toast: Toast; onDismiss: () => void }) {
  const [paused, setPaused] = useState(false);
  useEffect(() => {
    if (toast.tone === "error" || paused) return;
    const timer = setTimeout(onDismiss, 8000);
    return () => clearTimeout(timer);
  }, [toast.tone, paused, onDismiss]);
  return (
    <div className={`toast toast-${toast.tone}`} onPointerEnter={() => setPaused(true)} onPointerLeave={() => setPaused(false)} onFocus={() => setPaused(true)} onBlur={() => setPaused(false)}>
      <span className="toast-icon" aria-hidden="true">{toast.tone === "ok" ? "✓" : "!"}</span>
      <span className="toast-text">{toast.text}</span>
      <button type="button" className="icon-btn" aria-label={t("dismiss")} onClick={onDismiss}>
        <svg width="16" height="16" viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" stroke="currentColor" strokeWidth="2" strokeLinecap="round" /></svg>
      </button>
    </div>
  );
}

// ---------------------------------------------------------------- avatar and dates

/** Initials on a colour picked from the name, so the same person always looks the same. */
export function Avatar({ name, size = 36 }: { name: string; size?: number }) {
  const initials = name.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]?.toUpperCase()).join("") || "?";
  let h = 0;
  for (const c of name) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  return (
    <span className="avatar-lg" aria-hidden="true" style={{ width: size, height: size, "--av": `var(--accent-${(h % 6) + 1})` } as CSSProperties}>
      {initials}
    </span>
  );
}

const rtf = typeof Intl !== "undefined" ? new Intl.RelativeTimeFormat(undefined, { numeric: "auto" }) : null;
/** "3 days ago", "yesterday", "just now". */
export function relativeTime(iso?: string): string {
  if (!iso) return "";
  const s = Math.round((new Date(iso).getTime() - Date.now()) / 1000);
  const abs = Math.abs(s);
  if (!rtf || abs < 45) return t("justNow");
  const [n, unit]: [number, Intl.RelativeTimeFormatUnit] =
    abs < 3600 ? [Math.round(s / 60), "minute"] : abs < 86_400 ? [Math.round(s / 3600), "hour"] : abs < 30 * 86_400 ? [Math.round(s / 86_400), "day"]
      : abs < 365 * 86_400 ? [Math.round(s / (30 * 86_400)), "month"] : [Math.round(s / (365 * 86_400)), "year"];
  return rtf.format(n, unit);
}
export const fullDate = (iso?: string) => (iso ? new Date(iso).toLocaleString([], { dateStyle: "medium", timeStyle: "short" }) : "");

// ---------------------------------------------------------------- tabs

export type TabItem<T extends string> = { id: T; label: string; count?: number };

/**
 * Tabs following the W3C ARIA pattern: one tab stop, arrow keys, Home and End move and select. Give the content the
 * id `${idBase}-panel` with role="tabpanel" and aria-labelledby={`${idBase}-tab-${value}`}.
 */
export function Tabs<T extends string>({ label, idBase, tabs, value, onChange }: {
  label: string; idBase: string; tabs: readonly TabItem<T>[]; value: T; onChange: (v: T) => void;
}) {
  const refs = useRef(new Map<T, HTMLButtonElement>());
  const line = useRef<HTMLElement>(null);
  // Measured after each render, and again when the row changes size.
  useLayoutEffect(() => {
    const place = () => {
      const on = refs.current.get(value);
      const mark = line.current;
      if (!on || !mark) return;
      mark.style.width = `${on.offsetWidth}px`;
      mark.style.translate = `${on.offsetLeft}px ${on.offsetTop + on.offsetHeight - 3}px`;
    };
    place();
    const row = line.current?.parentElement;
    if (!row || typeof ResizeObserver === "undefined") return;
    const watch = new ResizeObserver(place);
    watch.observe(row);
    return () => watch.disconnect();
  });
  const onKeyDown = (e: React.KeyboardEvent) => {
    const i = tabs.findIndex((x) => x.id === value);
    const n = tabs.length;
    const next = e.key === "ArrowRight" ? (i + 1) % n : e.key === "ArrowLeft" ? (i + n - 1) % n : e.key === "Home" ? 0 : e.key === "End" ? n - 1 : -1;
    if (next < 0) return;
    e.preventDefault();
    onChange(tabs[next].id);
    refs.current.get(tabs[next].id)?.focus();
  };
  return (
    <div role="tablist" aria-label={label} className="tabs" onKeyDown={onKeyDown}>
      {tabs.map((x) => (
        <button key={x.id} type="button" role="tab" id={`${idBase}-tab-${x.id}`} aria-selected={value === x.id} aria-controls={`${idBase}-panel`}
          tabIndex={value === x.id ? 0 : -1} onClick={() => onChange(x.id)}
          ref={(el) => { if (el) refs.current.set(x.id, el); else refs.current.delete(x.id); }}>
          {x.label}
          {x.count !== undefined && <span className="chip small-chip">{x.count}</span>}
        </button>
      ))}
      <i ref={line} className="tab-line" aria-hidden="true" />
    </div>
  );
}

// ---------------------------------------------------------------- pagination

/** 1 … 4 5 6 … 20: at most seven slots, always with the first and last page. 0 stands for an ellipsis. */
export function pageSlots(page: number, pages: number): number[] {
  if (pages <= 7) return Array.from({ length: pages }, (_, i) => i + 1);
  if (page <= 4) return [1, 2, 3, 4, 5, 0, pages];
  if (page >= pages - 3) return [1, 0, pages - 4, pages - 3, pages - 2, pages - 1, pages];
  return [1, 0, page - 1, page, page + 1, 0, pages];
}

/**
 * "Showing 26–50 of 140", numbered pages and an optional page size. Renders nothing while everything fits on the
 * smallest page.
 */
export function Pagination({ label, page, pageSize, total, onPage, sizes, onPageSize }: {
  label: string; page: number; pageSize: number; total: number; onPage: (p: number) => void;
  sizes?: readonly number[]; onPageSize?: (n: number) => void;
}) {
  const id = useId();
  if (total <= (sizes ? Math.min(...sizes) : pageSize)) return null;
  const pages = Math.max(1, Math.ceil(total / pageSize));
  const current = Math.min(Math.max(1, page), pages);
  return (
    <nav className="pager" aria-label={label}>
      <p className="muted pager-range">{t("showingRange", { from: (current - 1) * pageSize + 1, to: Math.min(current * pageSize, total), total })}</p>
      {sizes && onPageSize && (
        <span className="pager-size">
          <label htmlFor={id} className="muted">{t("perPage")}</label>
          <select id={id} value={pageSize} onChange={(e) => onPageSize(Number(e.target.value))}>
            {sizes.map((n) => <option key={n} value={n}>{n}</option>)}
          </select>
        </span>
      )}
      {pages > 1 && (
        <ul className="pager-pages">
          <li><button type="button" className="small" disabled={current <= 1} onClick={() => onPage(current - 1)}>{t("previous")}</button></li>
          {pageSlots(current, pages).map((n, i) => n === 0
            ? <li key={`gap-${i}`} className="pager-gap" aria-hidden="true">…</li>
            : (
              <li key={n} className="pager-num">
                <button type="button" className="small" aria-current={n === current ? "page" : undefined} aria-label={t("goToPage", { page: n })} onClick={() => onPage(n)}>{n}</button>
              </li>
            ))}
          <li className="pager-compact muted">{t("pageOf", { page: current, pages })}</li>
          <li><button type="button" className="small" disabled={current >= pages} onClick={() => onPage(current + 1)}>{t("next")}</button></li>
        </ul>
      )}
    </nav>
  );
}

/** Client-side paging of a list already in memory. The page resets when `resetKey` (a search, a filter) changes. */
export function usePaged<T>(items: T[], pageSize: number, resetKey = "") {
  const [state, setState] = useState({ page: 1, key: resetKey });
  const pages = Math.max(1, Math.ceil(items.length / pageSize));
  const page = state.key === resetKey ? Math.min(state.page, pages) : 1;
  return {
    visible: items.slice((page - 1) * pageSize, page * pageSize),
    page,
    setPage: (p: number) => setState({ page: p, key: resetKey }),
  };
}

// ---------------------------------------------------------------- scroll area

/**
 * A list that scrolls inside its card once it is taller than `max` pixels, so a long list does not stretch the page.
 * While it overflows it is a named, focusable region, so it can be scrolled from the keyboard. A new `resetKey`
 * (another page of the list) starts it from the top.
 */
export function ScrollArea({ label, max = 560, resetKey, children }: { label: string; max?: number; resetKey?: string | number; children: React.ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  const [over, setOver] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (!el || typeof ResizeObserver === "undefined") return;
    const measure = () => setOver(el.scrollHeight > el.clientHeight + 1);
    const sizes = new ResizeObserver(measure);
    const watch = () => {
      sizes.disconnect();
      sizes.observe(el);
      for (const child of el.children) sizes.observe(child);
      measure();
    };
    const content = new MutationObserver(watch);
    content.observe(el, { childList: true });
    watch();
    return () => { sizes.disconnect(); content.disconnect(); };
  }, []);
  useEffect(() => { ref.current?.scrollTo?.({ top: 0 }); }, [resetKey]);
  return (
    <div ref={ref} className="scroll-area" data-over={over || undefined} style={{ "--scroll-max": `${max}px` } as CSSProperties}
      {...(over ? { tabIndex: 0, role: "region", "aria-label": label } : {})}>
      {children}
    </div>
  );
}

// ---------------------------------------------------------------- breadcrumb

/** Where this page sits. The last item is the current page and is not a link. */
export function Breadcrumb({ items: path }: { items: { href?: string; label: string }[] }) {
  // Every page sits under the dashboard.
  const items = [{ href: "/dashboard", label: t("navDashboard") }, ...path];
  // On wide screens the trail sits in the top bar; on narrow ones, above the page.
  const [slot, setSlot] = useState<HTMLElement | null>(null);
  useEffect(() => {
    const wide = window.matchMedia("(min-width: 800px)");
    const place = () => setSlot(wide.matches ? document.getElementById("topbar-crumbs") : null);
    place();
    wide.addEventListener("change", place);
    return () => wide.removeEventListener("change", place);
  }, []);
  const trail = (
    <nav aria-label={t("breadcrumb")} className="breadcrumb no-print">
      <ol>
        {items.map((x, i) => <li key={i} aria-current={i === items.length - 1 ? "page" : undefined}>{x.href ? <Link href={x.href}>{x.label}</Link> : x.label}</li>)}
      </ol>
    </nav>
  );
  return slot ? createPortal(trail, slot) : trail;
}
