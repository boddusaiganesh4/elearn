"use client";

import { useState } from "react";
import { t } from "@/i18n";
import { ErrorAlert, fmtTime } from "@/components/common";
import { getToken } from "@/lib/web/session";
import type { Role } from "@/lib/web/me";

export type Invite = { id: string; role: Role; classCode?: string; classRole?: string; expiresAt: string; used: boolean; code?: string };

/** Shows a new invite code once, with a link that fills it in on the sign-in page. */
export function InviteCode({ invite }: { invite: Invite }) {
  const link = typeof window !== "undefined" ? `${window.location.origin}/login?invite=${encodeURIComponent(invite.code ?? "")}` : "";
  return (
    <div className="notice" role="status">
      <p>{t("inviteMade", { role: t(`role_${invite.role}`), date: fmtTime(invite.expiresAt) })}</p>
      <p className="code-big" aria-label={(invite.code ?? "").split("").join(" ")}>{invite.code}</p>
      <p className="hint">{t("inviteLink")} <code className="secret">{link}</code></p>
    </div>
  );
}

/** Downloads a file from the API with the same credentials as api(): the session cookie or the shared token. */
export function DownloadButton({ path, filename }: { path: string; filename: string }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>(null);

  async function download() {
    setBusy(true);
    setError(null);
    try {
      const token = getToken();
      const res = await fetch(path, { credentials: "same-origin", headers: { ...(token ? { Authorization: `Bearer ${token}` } : {}), "X-Studio-Client": "web" } });
      if (!res.ok) throw new Error(`Download failed (${res.status})`);
      const url = URL.createObjectURL(await res.blob());
      const a = Object.assign(document.createElement("a"), { href: url, download: filename });
      document.body.append(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
    } catch (e) {
      setError(e);
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <button className="small" disabled={busy} onClick={() => void download()}>{t("downloadActivity")}</button>
      <ErrorAlert error={error} />
    </>
  );
}
