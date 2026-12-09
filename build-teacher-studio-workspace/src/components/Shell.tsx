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
          {brand.name}
          <small>{brand.tagline}</small>
        </Link>
        {!onLogin && (
          <nav aria-label="Main">
            <Link className="btn" href="/">{t("navClasses")}</Link>
            <Link className="btn" href="/commons">{t("navCommons")}</Link>
            <Link className="btn" href="/settings">{t("navSettings")}</Link>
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
