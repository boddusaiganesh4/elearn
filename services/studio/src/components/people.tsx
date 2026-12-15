"use client";

import { useState } from "react";
import { t } from "@/i18n";
import { ErrorAlert } from "@/components/common";

/** Downloads a file from the API with the same credentials as api(): the session cookie. */
export function DownloadButton({ path, filename, label }: { path: string; filename: string; label?: string }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>(null);

  async function download() {
    setBusy(true);
    setError(null);
    try {
      const res = await fetch(path, { credentials: "same-origin", headers: { "X-Studio-Client": "web" } });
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
      <button className="small" disabled={busy} onClick={() => void download()}>{label ?? t("downloadActivity")}</button>
      <ErrorAlert error={error} />
    </>
  );
}

/** A temporary password, shown once, with a copy button. */
export function ShownOnce({ message, secret }: { message: string; secret: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <div className="notice" role="status">
      <p>{message}</p>
      <div className="row">
        <code className="code-big secret-once" tabIndex={0}>{secret}</code>
        <button type="button" className="small" onClick={() => void navigator.clipboard?.writeText(secret).then(() => setCopied(true))}>
          {copied ? t("copied") : t("copy")}
        </button>
      </div>
    </div>
  );
}
