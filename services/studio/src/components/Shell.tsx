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
import { BrandMark, Icon } from "@/components/icons";
import { isSitePath } from "@/content/nav";
import { GlobalSearch, Notifications, ThemeToggle } from "@/components/TopbarTools";
import { SideBar, type Brand } from "@/components/SideBar";
import { setPref, useLook, useMedia, usePref } from "@/lib/web/frame";

const OPEN_PATHS = ["/login", "/register", "/reset"];
/** The chapter screens: the side bar stays folded there, to leave the width to the work. */
const CHAPTER_SCREEN = /^\/classes\/[^/]+\/chapters\/[^/]+$/;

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
  useLook(!open && !site);
  // Folded by choice on a wide window; folded by itself on a narrower one until opened; always folded on the chapter screens.
  const narrow = useMedia("(max-width: 1119.98px)");
  const chosen = usePref("sidebar");
  const [opened, setOpened] = useState(false);
  const chapterScreen = CHAPTER_SCREEN.test(path);
  const mini = chapterScreen || (narrow ? !opened : chosen === "mini");
  const fold = chapterScreen ? undefined : () => (narrow ? setOpened(!opened) : setPref("sidebar", chosen === "mini" ? "" : "mini"));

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
          <div className={`app${mini ? " folded" : ""}`}>
            <aside className="sidebar">
              <SideBar brand={brand} me={me} mini={mini} onFold={fold} onSignOut={() => void signOut()} />
            </aside>
            <dialog ref={drawer} className="drawer" aria-label={t("menu")} onClose={() => setDrawerOpen(false)} onClick={(e) => { if (e.target === drawer.current) setDrawerOpen(false); }}>
              {drawerOpen && (
                <div className="drawer-body">
                  <button type="button" className="icon-btn drawer-close" aria-label={t("close")} onClick={() => setDrawerOpen(false)}><Icon name="close" /></button>
                  <SideBar brand={brand} me={me} mini={false} onGo={() => setDrawerOpen(false)} onSignOut={() => void signOut()} />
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
                    <ol><li aria-current="page">{t("navDashboard")}</li></ol>
                  </nav>
                )}
                </div>
                <div className="topbar-tools">
                  <GlobalSearch admin={admin} />
                  <ThemeToggle />
                  <Notifications />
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
