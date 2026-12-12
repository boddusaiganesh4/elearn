"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { AuthCard } from "@/components/AuthLayout";
import { PasswordForm } from "@/components/password";
import { post } from "@/lib/web/api";
import { useT } from "@/lib/web/locale";

/**
 * The page a reset email links to: /reset#token=… The token is in the fragment, so it never reaches server logs or
 * the Referer header. It is removed from the address bar once read.
 */
export default function ResetPage() {
  const t = useT();
  const router = useRouter();
  const [token, setToken] = useState<string | null>(null);

  useEffect(() => {
    const found = new URLSearchParams(window.location.hash.replace(/^#/, "")).get("token") ?? "";
    // eslint-disable-next-line react-hooks/set-state-in-effect -- read the fragment once on mount
    setToken(found);
    if (found) window.history.replaceState(null, "", "/reset");
  }, []);

  return (
    <AuthCard strip={t("loginStrip")} title={t("resetTitle")}>
      {token === null ? null : token ? (
        <div>
          <PasswordForm submitLabel={t("savePassword")} onSubmit={async ({ password }) => {
            await post("/v1/auth/reset", { token, password });
            router.replace("/login?reset=1");
          }} />
        </div>
      ) : (
        <div className="stack">
          <p className="notice" role="note">{t("resetNoToken")}</p>
          <Link className="btn" href="/login">{t("backToSignIn")}</Link>
        </div>
      )}
    </AuthCard>
  );
}
