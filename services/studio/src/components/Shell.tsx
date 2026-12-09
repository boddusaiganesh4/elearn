"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { t } from "@/i18n";
import { clearToken, getToken } from "@/lib/web/session";

/** Page frame: skip link, brand, navigation and the sign-in guard. Tokens stay in sessionStorage. */
export function Shell({ brand, children }: { brand: { name: string; tagline: string }; children: React.ReactNode }) {
  const path = usePathname();
  const router = useRouter();
  const [ready, setReady] = useState(false);
  const onLogin = path === "/login";

  useEffect(() => {
    if (!onLogin && !getToken()) router.replace("/login");
    // eslint-disable-next-line react-hooks/set-state-in-effect -- one-time client-only read (sessionStorage / first fetch)
    else setReady(true);
  }, [onLogin, router, path]);

  return (
    <>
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
        {!onLogin && (
          <nav aria-label="Main">
            <Link className="btn nav" aria-current={path === "/" || path.startsWith("/classes") ? "page" : undefined} href="/">{t("navClasses")}</Link>
            <Link className="btn nav" aria-current={path.startsWith("/commons") ? "page" : undefined} href="/commons">{t("navCommons")}</Link>
            <Link className="btn nav" aria-current={path.startsWith("/settings") ? "page" : undefined} href="/settings">{t("navSettings")}</Link>
            <button onClick={() => { clearToken(); router.replace("/login"); }}>{t("signOut")}</button>
          </nav>
        )}
      </header>
      <main id="main" tabIndex={-1}>
        {ready || onLogin ? children : <div className="page" role="status"><p>{t("loading")}</p><div className="skeleton" /></div>}
      </main>
    </>
  );
}
