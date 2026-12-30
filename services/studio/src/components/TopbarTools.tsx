"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useId, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { t } from "@/i18n";
import { Icon, type IconName } from "@/components/icons";
import { Modal } from "@/components/ui";
import { attentionCount, attentionItems, useOverview } from "@/lib/web/overview";
import { languageName } from "@/lib/languages";
import { setPref, useMedia, usePref } from "@/lib/web/frame";

/** "⌘" on Apple devices, "Ctrl" elsewhere. */
export function useModKey(): string {
  return useSyncExternalStore(() => () => {}, () => (/Mac|iPhone|iPad/.test(navigator.platform) ? "⌘" : "Ctrl "), () => "Ctrl ");
}

// ---------------------------------------------------------------- search across classes (APG combobox in a dialog)

type Hit = { id: string; group: string; icon: IconName; label: string; detail: string; href: string };

export function GlobalSearch({ admin }: { admin: boolean }) {
  const mod = useModKey();
  const router = useRouter();
  const { data, reload } = useOverview();
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState("");
  const [at, setAt] = useState(0);
  const dialog = useRef<HTMLDialogElement>(null);
  const id = useId();

  const show = () => {
    reload();
    setQ("");
    setAt(0);
    setOpen(true);
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setQ("");
        setAt(0);
        setOpen(true);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  useEffect(() => {
    const d = dialog.current;
    if (!d) return;
    if (open && !d.open) d.showModal();
    if (!open && d.open) d.close();
  }, [open]);

  const all = useMemo<Hit[]>(() => {
    const pages: [string, string, IconName][] = [
      [t("navDashboard"), "/dashboard", "navHome"], [t("navClasses"), "/", "navClasses"], [t("navMessages"), "/messages", "chat"], [t("navAnalytics"), "/analytics", "navInsights"],
      [t("navCommons"), "/commons", "navWords"], [t("navResources"), "/resources", "navPrint"], [t("navSettings"), "/settings", "navGear"],
      ...(admin ? [[t("navAdmin"), "/admin", "navPeople"], [t("navSiteMessages"), "/admin/messages", "mail"]] as [string, string, IconName][] : []),
    ];
    const names = new Map((data?.classes ?? []).map((c) => [c.classCode, c.name]));
    return [
      ...(data?.classes ?? []).map((c) => ({ id: `c-${c.classCode}`, group: t("navClasses"), icon: "classes" as IconName, label: c.name, detail: `${c.subject} · ${t("gradeN", { n: c.grade })} · ${languageName(c.language)} · ${c.classCode}`, href: `/classes/${c.classCode}` })),
      ...(data?.chapters ?? []).map((c) => ({ id: `h-${c.classCode}-${c.chapterId}`, group: t("chapters"), icon: "resources" as IconName, label: c.title, detail: names.get(c.classCode) ?? c.classCode, href: `/classes/${c.classCode}/chapters/${c.chapterId}` })),
      ...pages.map(([label, href, icon]) => ({ id: `p-${href}`, group: t("searchPages"), icon, label, detail: "", href })),
    ];
  }, [data, admin]);

  const needle = q.trim().toLowerCase();
  const hits = (needle ? all.filter((h) => `${h.label} ${h.detail}`.toLowerCase().includes(needle)) : all).slice(0, 12);
  const active = hits[Math.min(at, hits.length - 1)];

  const go = (h: Hit) => {
    setOpen(false);
    router.push(h.href);
  };
  const onKey = (e: React.KeyboardEvent) => {
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      if (!hits.length) return;
      const next = (Math.min(at, hits.length - 1) + (e.key === "ArrowDown" ? 1 : hits.length - 1)) % hits.length;
      setAt(next);
      document.getElementById(`${id}-${hits[next].id}`)?.scrollIntoView({ block: "nearest" });
    } else if (e.key === "Enter" && active) {
      e.preventDefault();
      go(active);
    }
  };

  return (
    <>
      <button type="button" className="search-trigger" title={t("searchAcross")} onClick={show} aria-haspopup="dialog" aria-keyshortcuts="Control+K Meta+K">
        <Icon name="search" size={18} />
        <span className="search-trigger-text">{t("searchJump")}</span>
        <kbd aria-hidden="true">{mod}K</kbd>
      </button>
      <dialog ref={dialog} className="modal modal-md palette" aria-label={t("searchAcross")}
        onCancel={(e) => { e.preventDefault(); setOpen(false); }} onClick={(e) => { if (e.target === dialog.current) setOpen(false); }}>
        {open && (
          <div className="modal-body">
            <div className="palette-input">
              <Icon name="search" />
              <input autoFocus type="text" role="combobox" aria-label={t("searchAcross")} aria-expanded={hits.length > 0} aria-controls={`${id}-list`}
                aria-activedescendant={active ? `${id}-${active.id}` : undefined} aria-autocomplete="list" autoComplete="off" spellCheck={false}
                placeholder={t("searchAcrossPlaceholder")} value={q} onChange={(e) => { setQ(e.target.value); setAt(0); }} onKeyDown={onKey} />
              <button type="button" className="icon-btn" aria-label={t("close")} onClick={() => setOpen(false)}><Icon name="close" size={18} /></button>
            </div>
            <ul className="palette-list" role="listbox" id={`${id}-list`} aria-label={t("searchResults")}>
              {hits.map((h, i) => (
                <li key={h.id} id={`${id}-${h.id}`} role="option" aria-selected={h === active} onPointerMove={() => setAt(i)} onClick={() => go(h)}>
                  <span className="palette-icon"><Icon name={h.icon} size={18} /></span>
                  <span className="palette-text"><span>{h.label}</span>{h.detail && <small>{h.detail}</small>}</span>
                  <span className="palette-group">{h.group}</span>
                </li>
              ))}
            </ul>
            <p className="palette-foot" role="status">{hits.length ? t("searchHint") : t("searchNone")}</p>
          </div>
        )}
      </dialog>
    </>
  );
}

// ---------------------------------------------------------------- notifications (a disclosure, not a menu)

export function Notifications() {
  const { data, reload } = useOverview();
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const btn = useRef<HTMLButtonElement>(null);
  const id = useId();
  const items = attentionItems(data);
  const count = attentionCount(items);

  useEffect(() => {
    if (!open) return;
    const away = (e: PointerEvent) => { if (!box.current?.contains(e.target as Node)) setOpen(false); };
    const esc = (e: KeyboardEvent) => { if (e.key === "Escape") { setOpen(false); btn.current?.focus(); } };
    document.addEventListener("pointerdown", away);
    document.addEventListener("keydown", esc);
    return () => {
      document.removeEventListener("pointerdown", away);
      document.removeEventListener("keydown", esc);
    };
  }, [open]);

  return (
    <div className="notif" ref={box} onBlur={(e) => { if (e.relatedTarget && !box.current?.contains(e.relatedTarget as Node)) setOpen(false); }}>
      <button ref={btn} type="button" className="round-btn" aria-expanded={open} aria-controls={open ? id : undefined}
        aria-label={count ? t("notificationsN", { n: count }) : t("notifications")}
        onClick={() => { if (!open) reload(); setOpen(!open); }}>
        <Icon name="bell" size={22} />
        {count > 0 && <span className="badge" aria-hidden="true">{count > 9 ? "9+" : count}</span>}
      </button>
      {open && (
        <div className="popover" id={id} role="group" aria-label={t("notifications")}>
          <h2>{t("notifications")}</h2>
          {items.length === 0 ? <p className="muted">{t("notificationsNone")}</p> : (
            <ul className="attention">
              {items.slice(0, 8).map((i) => (
                <li key={i.key}>
                  <Link href={i.href} onClick={() => setOpen(false)}>
                    <span className={`dot ${i.tone}`} aria-hidden="true" />
                    <span><strong>{i.title}</strong><small>{i.detail}</small></span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
          <Link className="popover-foot" href="/dashboard" onClick={() => setOpen(false)}>{t("openDashboard")}</Link>
        </div>
      )}
    </div>
  );
}

// ---------------------------------------------------------------- light and dark

/** Flips between light and dark. Until it is first pressed the studio follows the device. */
export function ThemeToggle() {
  const chosen = usePref("theme");
  const device = useMedia("(prefers-color-scheme: dark)");
  const dark = chosen ? chosen === "dark" : device;
  const label = t(dark ? "themeToLight" : "themeToDark");
  return (
    <button type="button" className="round-btn" aria-label={label} title={label} onClick={() => setPref("theme", dark ? "light" : "dark")}>
      <Icon name={dark ? "sun" : "moon"} size={20} />
    </button>
  );
}

// ---------------------------------------------------------------- help

/** How the studio works, and its keys. Opened from the side bar. */
export function Help() {
  const [open, setOpen] = useState(false);
  const mod = useModKey();
  const keys: [string, string][] = [[`${mod}K`, t("searchAcross")], [`${mod}F`, t("helpFindClass")], ["J / K", t("helpNextItem")], ["E", t("helpEdit")], ["V", t("helpVerified")], ["F", t("helpFlag")]];
  return (
    <>
      <button type="button" className="sb-item" aria-haspopup="dialog" title={t("helpSupport")} onClick={() => setOpen(true)}><Icon name="navHelp" /><span>{t("help")}</span></button>
      {open && (
        <Modal open size="md" title={t("help")} onClose={() => setOpen(false)}
          footer={<><Link className="btn" href="/resources" onClick={() => setOpen(false)}>{t("navResources")}</Link><button type="button" className="primary" onClick={() => setOpen(false)}>{t("done")}</button></>}>
          <h3>{t("howItWorks")}</h3>
          <ol className="help-steps">{[1, 2, 3, 4, 5].map((n) => <li key={n}>{t(`howStep${n}` as "howStep1")}</li>)}</ol>
          <h3>{t("keyboard")}</h3>
          <dl className="keys">{keys.map(([k, what]) => <div key={k}><dt><kbd>{k}</kbd></dt><dd>{what}</dd></div>)}</dl>
        </Modal>
      )}
    </>
  );
}
