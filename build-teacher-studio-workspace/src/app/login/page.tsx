"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { t } from "@/i18n";
import { ErrorAlert, Field } from "@/components/common";
import { api } from "@/lib/web/api";
import { setToken } from "@/lib/web/session";

export default function Login() {
  const router = useRouter();
  const [token, setValue] = useState("");
  const [error, setError] = useState<unknown>(null);
  const [busy, setBusy] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    setToken(token.trim());
    try {
      await api("/v1/classes");
      router.replace("/");
    } catch (err) {
      setError(err);
      setBusy(false);
    }
  }

  return (
    <div className="page page-narrow">
      <form className="card" onSubmit={submit}>
        <h1>{t("loginTitle")}</h1>
        <p className="muted">{t("loginHelp")}</p>
        <ErrorAlert error={error} />
        <Field id="token" label={t("token")}>
          <input id="token" type="password" autoComplete="off" required value={token} onChange={(e) => setValue(e.target.value)} />
        </Field>
        <button className="primary" disabled={busy || !token.trim()}>{t("signIn")}</button>
      </form>
    </div>
  );
}
