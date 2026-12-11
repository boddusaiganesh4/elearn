"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { t } from "@/i18n";
import { api, get, put } from "@/lib/web/api";
import { MeContext, type Me } from "@/lib/web/me";
import { PasswordForm } from "@/components/password";
import { clearAllUndo } from "@/lib/web/review";

const OPEN_PATHS = ["/login", "/reset"];

/** Page frame: skip link, brand, navigation and the sign-in guard. It asks the API who is signed in before showing a page. */
export function Shell({ brand, children }: { brand: { name: string; tagline: string }; children: React.ReactNode }) {
  const path = usePathname();
  const router = useRouter();
  const [me, setMe] = useState<Me | null>(null);
  const open = OPEN_PATHS.includes(path);

  useEffect(() => {
    if (open) return;
    // A 401 here sends the browser to /login (see api()).
    get<Me>("/v1/me").then(setMe).catch(() => undefined);
  }, [open, path]);

  async function signOut() {
    await api("/v1/auth/logout", { method: "POST" }).catch(() => undefined);
    clearAllUndo();
    setMe(null);
    router.replace("/login");
  }

  return (
    <MeContext.Provider value={me}>
      <a className="skip" href="#main">{t("skip")}</a>
      <header className="topbar">
        <Link href="/" className="brand">
          <svg className="brand-mark" width="34" height="34" viewBox="0 0 32 32" aria-hidden="true" focusable="false">
            <rect width="32" height="32" rx="9" fill="var(--primary)" />
            <path d="M9 21V11.5A2.5 2.5 0 0 1 11.5 9H23v12H11.5A2.5 2.5 0 0 0 9 23.5" fill="none" stroke="var(--on-primary)" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
            <path d="M13.5 15.5l2.2 2.2 4.3-4.6" fill="none" stroke="var(--on-primary)" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
          <span>{brand.name}<small>{brand.tagline}</small></span>
        </Link>
        {!open && (
          <>
            <nav aria-label="Main">
              <Link className="btn nav" aria-current={path === "/" || path.startsWith("/classes") ? "page" : undefined} href="/">{t("navClasses")}</Link>
              <Link className="btn nav" aria-current={path.startsWith("/commons") ? "page" : undefined} href="/commons">{t("navCommons")}</Link>
              {me?.role === "admin" && <Link className="btn nav" aria-current={path.startsWith("/admin") ? "page" : undefined} href="/admin">{t("navAdmin")}</Link>}
              <Link className="btn nav" aria-current={path.startsWith("/settings") ? "page" : undefined} href="/settings">{t("navSettings")}</Link>
            </nav>
            <div className="account">
              {me && (
                <span className="whoami" title={`${me.email} · ${t("whoAccount", { role: t(`role_${me.role}`) })}`}>
                  <span aria-hidden="true" className="avatar">{me.name.slice(0, 1).toUpperCase()}</span>
                  <span className="whoami-name">{me.name}</span>
                  <span className="sr-only">, {t(`role_${me.role}`)}</span>
                </span>
              )}
              <button onClick={() => void signOut()}>{t("signOut")}</button>
            </div>
          </>
        )}
      </header>
      <main id="main" tabIndex={-1}>
        {open ? children : !me ? <div className="page" role="status"><p>{t("loading")}</p><div className="skeleton" /></div> : me.mustChangePassword ? (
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
        ) : children}
      </main>
    </MeContext.Provider>
  );
}
