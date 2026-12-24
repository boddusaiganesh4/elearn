"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { t } from "@/i18n";
import { api, get, put } from "@/lib/web/api";
import { MeContext, type Me } from "@/lib/web/me";
import { OverviewContext } from "@/lib/web/overview";
import type { Overview } from "@/lib/types";
import { PasswordForm } from "@/components/password";
import { AuthLayout } from "@/components/AuthLayout";
import { clearAllUndo } from "@/lib/web/review";
import { BrandMark, Icon, type IconName } from "@/components/icons";
import { isSitePath } from "@/content/nav";
import { GlobalSearch, Help, Notifications } from "@/components/TopbarTools";
import { Avatar } from "@/components/ui";
import { groupClasses } from "@/lib/web/groups";

const OPEN_PATHS = ["/login", "/register", "/reset"];

type Brand = { name: string; badge: string; tagline: string };

function NavLinks({ admin, classes, onGo }: { admin: boolean; classes?: number; onGo?: () => void }) {
  const path = usePathname();
  const items: [string, string, IconName, boolean][] = [
    ["/dashboard", t("navDashboard"), "home", path.startsWith("/dashboard")],
    ["/", t("navClasses"), "classes", path === "/" || path.startsWith("/classes") || path.startsWith("/class/")],
    ["/commons", t("navCommons"), "glossary", path.startsWith("/commons")],
    ["/analytics", t("navAnalytics"), "analytics", path.startsWith("/analytics")],
    ["/resources", t("navResources"), "resources", path.startsWith("/resources")],
    ...(admin ? [["/admin", t("navAdmin"), "accounts", path.startsWith("/admin")] as [string, string, IconName, boolean]] : []),
    ["/settings", t("navSettings"), "settings", path.startsWith("/settings")],
  ];
  return (
    <ul className="side-nav">
      {items.map(([href, label, icon, current]) => (
        <li key={href}>
          <Link href={href} aria-current={current ? "page" : undefined} title={label} onClick={onGo}>
            <Icon name={icon} size={22} />
            <span>{label}</span>
            {href === "/" && !!classes && <small className="side-count">{t("classesN", { n: classes })}</small>}
          </Link>
        </li>
      ))}
    </ul>
  );
}

function BrandBlock({ brand, onGo }: { brand: Brand; onGo?: () => void }) {
  return (
    <div className="side-brand">
      <Link href="/" className="brand" onClick={onGo}>
        <BrandMark />
        <span>{brand.name} <em className="ai-badge">{brand.badge}</em></span>
      </Link>
      <p>{brand.tagline}</p>
    </div>
  );
}

/** Page frame: skip link, sidebar, top bar and the sign-in guard. It asks the API who is signed in before showing a page. */
export function Shell({ brand, children }: { brand: Brand; children: React.ReactNode }) {
  const path = usePathname();
  const router = useRouter();
  const [me, setMe] = useState<Me | null>(null);
  const [overview, setOverview] = useState<Overview | null>(null);
  const drawer = useRef<HTMLDialogElement>(null);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const open = OPEN_PATHS.includes(path);
  const site = isSitePath(path); // the public pages have their own frame and ask nothing about who is signed in
  const ready = !!me && !me.mustChangePassword && me.role !== "student";

  useEffect(() => {
    if (open || site) return;
    // A 401 here sends the browser to /login (see api()).
    get<Me>("/v1/me").then(setMe).catch(() => undefined);
  }, [open, site, path]);

  const reload = useCallback(() => void get<Overview>("/v1/overview").then(setOverview).catch(() => undefined), []);
  useEffect(() => { if (ready && !open && !site) reload(); }, [ready, open, site, path, reload]);

  useEffect(() => {
    const d = drawer.current;
    if (!d) return;
    if (drawerOpen && !d.open) d.showModal();
    if (!drawerOpen && d.open) d.close();
  }, [drawerOpen]);

  async function signOut() {
    await api("/v1/auth/logout", { method: "POST" }).catch(() => undefined);
    clearAllUndo();
    setMe(null);
    setOverview(null);
    router.replace("/login");
  }

  // A grade and section counts once, however many subjects it has.
  const classCount = overview ? groupClasses(overview.classes).length : undefined;

  const content = open ? children : !me ? <div className="page" role="status"><p>{t("loading")}</p><div className="skeleton" /></div> : me.mustChangePassword ? (
    <div className="page page-narrow">
      <h1>{t("mustChangeTitle")}</h1>
      <section className="card stack">
        <p>{t("mustChangeHelp")}</p>
        <PasswordForm current submitLabel={t("savePassword")} onSubmit={async (v) => {
          await put("/v1/me/password", v);
          setMe({ ...me, mustChangePassword: false });
        }} />
      </section>
    </div>
  ) : (
    <>
      {!open && me.approved === false && <p className="notice unverified" role="status">{t("unverifiedBanner")}</p>}
      {children}
    </>
  );

  const admin = me?.role === "admin";

  if (site) return <>{children}</>;

  return (
    <MeContext.Provider value={me}>
      <OverviewContext.Provider value={{ data: overview, reload }}>
        <a className="skip" href="#main">{t("skip")}</a>
        {open ? <AuthLayout brand={brand}>{content}</AuthLayout> : (
          <div className="app">
            <aside className="sidebar">
              <BrandBlock brand={brand} />
              <nav aria-label="Main"><NavLinks admin={admin} classes={classCount} /></nav>
              <div className="side-foot"><Help side /></div>
            </aside>
            <dialog ref={drawer} className="drawer" aria-label={t("menu")} onClose={() => setDrawerOpen(false)} onClick={(e) => { if (e.target === drawer.current) setDrawerOpen(false); }}>
              {drawerOpen && (
                <div className="drawer-body">
                  <button type="button" className="icon-btn drawer-close" aria-label={t("close")} onClick={() => setDrawerOpen(false)}><Icon name="close" /></button>
                  <BrandBlock brand={brand} onGo={() => setDrawerOpen(false)} />
                  <nav aria-label="Main"><NavLinks admin={admin} classes={classCount} onGo={() => setDrawerOpen(false)} /></nav>
                </div>
              )}
            </dialog>
            <div className="app-body">
              <header className="topbar">
                <button type="button" className="icon-btn menu-toggle" aria-label={t("menu")} aria-haspopup="dialog" onClick={() => setDrawerOpen(true)}><Icon name="menu" size={24} /></button>
                <Link href="/" className="brand topbar-brand" aria-label={brand.name}><BrandMark size={32} /></Link>
                <div id="topbar-crumbs" className="crumb-slot">
                {path === "/dashboard" && (
                  <nav className="breadcrumb" aria-label={t("breadcrumb")}>
                    <ol><li><Link href="/dashboard">{t("navDashboard")}</Link></li><li aria-current="page">{t("overview")}</li></ol>
                  </nav>
                )}
                </div>
                <div className="topbar-tools">
                  <GlobalSearch admin={admin} />
                  <Notifications />
                  <Help />
                  {me && (
                    <span className="whoami" title={`${me.email} · ${t("whoAccount", { role: t(`role_${me.role}`) })}`}>
                      <Avatar name={me.name} size={40} />
                      <span className="whoami-text"><span className="whoami-name">{me.name}</span><small>{t(`role_${me.role}`)}</small></span>
                    </span>
                  )}
                  <button type="button" className="sign-out" onClick={() => void signOut()}><Icon name="signOut" size={18} /><span>{t("signOut")}</span></button>
                </div>
              </header>
              <main id="main" tabIndex={-1}>{content}</main>
            </div>
          </div>
        )}
      </OverviewContext.Provider>
    </MeContext.Provider>
  );
}
