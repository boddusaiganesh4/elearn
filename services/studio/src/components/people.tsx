"use client";

import { useState } from "react";
import { t } from "@/i18n";
import { ErrorAlert } from "@/components/common";
import { Avatar, Modal, useToast } from "@/components/ui";

const LEARNER_ORIGIN = process.env.NEXT_PUBLIC_LEARNER_ORIGIN ?? "http://localhost:5105";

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

/** A student account that was just made: its temporary password is shown once, with what to hand over. */
export function NewAccount({ account: made, onClose }: { account: { name: string; email: string; password: string; invited?: boolean }; onClose: () => void }) {
  const toast = useToast();
  return (
    <Modal open size="md" title={t("accountCreatedTitle")} onClose={onClose}
      description={<p className="notice" role="note">{t("shownOnceWarning")}</p>}
      footer={<button type="button" className="primary" onClick={onClose}>{t("done")}</button>}>
      <div className="cred">
        <div className="person"><Avatar name={made.name} /><div className="person-text"><span className="person-name">{made.name}</span><span className="person-email">{made.email}</span></div></div>
        <div className="cred-secret"><span className="muted fine">{t("temporaryPassword")}</span><code className="secret-code">{made.password}</code></div>
        {made.invited && <p className="notice" role="status">{t("invitedNote")}</p>}
        <p className="hint">{t("studentSignInWhere", { url: LEARNER_ORIGIN })}</p>
        <div className="row">
          <button type="button" className="small" onClick={() => void navigator.clipboard?.writeText(made.password).then(() => toast(t("copied")))}>{t("copyPassword")}</button>
          <button type="button" className="small" onClick={() => void navigator.clipboard?.writeText(`${t("credName")}: ${made.name}\n${t("credEmail")}: ${made.email}\n${t("credPassword")}: ${made.password}\n${t("credWhere")}: ${LEARNER_ORIGIN}\n${t("credNote")}`).then(() => toast(t("copied")))}>{t("copyDetails")}</button>
        </div>
      </div>
    </Modal>
  );
}
