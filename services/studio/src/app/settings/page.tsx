"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { Avatar, Breadcrumb, Modal } from "@/components/ui";
import { t } from "@/i18n";
import { ErrorAlert, Loading } from "@/components/common";
import { Icon } from "@/components/icons";
import { PasswordForm } from "@/components/password";
import { PROVIDER_NAMES, ProviderMark, useAuthConfig, type Provider } from "@/components/AuthParts";
import { api, ApiProblem, del, messageOf, post, put } from "@/lib/web/api";
import { useMe, type Me } from "@/lib/web/me";
import { useOverview } from "@/lib/web/overview";
import "../pages.css";

const CLASSES_SHOWN = 4;

export default function Settings() {
  const me = useMe();
  if (!me) return <div className="page"><Loading /></div>;
  return (
    <div className="page settings-page">
      <Breadcrumb items={[{ label: t("navSettings") }]} />
      <header className="page-head">
        <div>
          <h1>{t("settingsTitle")}</h1>
          <p className="muted">{t("settingsHelp")}</p>
        </div>
      </header>
      <Profile me={me} />
      <Password me={me} />
      <ConnectedAccounts me={me} />
      <DeleteAccount me={me} />
    </div>
  );
}

/** Who is signed in. Name, email and role are changed by the school admin, so they are shown, not edited. */
function Profile({ me }: { me: Me }) {
  const { data } = useOverview();
  const names = new Map(data?.classes.map((c) => [c.classCode, c.name]));
  const mine = me.classes.filter((c) => names.has(c.classCode));
  return (
    <section className="card set-profile" aria-labelledby="acc-h">
      <Avatar name={me.name} size={72} />
      <div className="set-who">
        <h2 id="acc-h">{me.name}<span className={`role-badge role-${me.role}`}>{t(`role_${me.role}`)}</span></h2>
        <p className="muted">{me.email}</p>
        {mine.length > 0 && (
          <ul className="set-classes" aria-label={t("yourClasses")}>
            {mine.slice(0, CLASSES_SHOWN).map((c) => <li key={c.classCode}><Link className="chip" href={`/classes/${c.classCode}`}>{names.get(c.classCode)}</Link></li>)}
            {mine.length > CLASSES_SHOWN && <li><Link className="chip" href="/">{t("moreClasses", { n: mine.length - CLASSES_SHOWN })}</Link></li>}
          </ul>
        )}
      </div>
      <div className="set-note">
        {me.role === "admin"
          ? <><p className="muted fine">{t("profileAdminNote")}</p><Link className="btn" href="/admin"><Icon name="accounts" size={18} />{t("adminTitle")}</Link></>
          : <p className="muted fine">{t("profileNote")}</p>}
      </div>
    </section>
  );
}

/** One group of settings: what it is on the left, the controls on the right. */
function Row({ id, title, help, children }: { id: string; title: string; help: string; children: React.ReactNode }) {
  return (
    <section className="set-row" aria-labelledby={id}>
      <div className="set-intro">
        <h2 id={id}>{title}</h2>
        <p className="muted">{help}</p>
      </div>
      <div className="card set-body">{children}</div>
    </section>
  );
}

function Password({ me }: { me: Me }) {
  const [notice, setNotice] = useState("");
  return (
    <Row id="pw-h" title={t(me.hasPassword ? "changePasswordTitle" : "setPasswordTitle")} help={t(me.hasPassword ? "passwordSignsOut" : "noPasswordHelp")}>
      {notice && <p className="notice ok" role="status">{notice}</p>}
      {me.hasPassword ? (
        <PasswordForm current username={me.email} submitLabel={t("savePassword")} onSubmit={async (v) => {
          setNotice("");
          await put("/v1/me/password", v);
          setNotice(t("passwordSaved"));
        }} />
      ) : (
        <button type="button" className="primary" onClick={() => void post("/v1/auth/forgot", { email: me.email }).then(() => setNotice(t("forgotSent"))).catch(() => setNotice(t("errorTitle")))}>
          <Icon name="mail" size={18} />{t("emailSetLink")}
        </button>
      )}
    </Row>
  );
}

/** Google and Microsoft accounts that can sign in as you. Connecting goes to the provider and comes back here. */
function ConnectedAccounts({ me }: { me: Me }) {
  const config = useAuthConfig();
  const [gone, setGone] = useState<Provider[]>([]);
  const [asking, setAsking] = useState<Provider | null>(null);
  const [error, setError] = useState<unknown>(null);
  const [came, setCame] = useState<{ text: string; ok: boolean } | null>(null);
  useEffect(() => {
    const query = new URLSearchParams(window.location.search);
    const linked = query.get("linked") as Provider | null;
    const failed = query.get("error");
    // eslint-disable-next-line react-hooks/set-state-in-effect -- read the query once on mount
    if (linked && PROVIDER_NAMES[linked]) setCame({ text: t("linkedNotice", { name: PROVIDER_NAMES[linked] }), ok: true });
    else if (failed === "in_use") setCame({ text: t("oauth_in_use", { name: "" }), ok: false });
    else if (failed === "cancelled") setCame({ text: t("oauth_cancelled"), ok: false });
    else if (failed) setCame({ text: t("oauth_failed", { name: "Google / Microsoft" }), ok: false });
  }, []);

  function disconnect(p: Provider) {
    setAsking(null);
    setError(null);
    void del(`/v1/me/identities/${p}`).then(() => setGone((g) => [...g, p])).catch(setError);
  }

  return (
    <Row id="link-h" title={t("connectedTitle")} help={t("connectedHelp")}>
      {came && <p className={`notice${came.ok ? " ok" : ""}`} role="status">{came.text}</p>}
      <ErrorAlert error={error} />
      <ul className="set-list">
        {(["google", "microsoft"] as const).map((p) => {
          const linked = me.providers.includes(p) && !gone.includes(p);
          const ready = config?.providers[p];
          const name = PROVIDER_NAMES[p];
          return (
            <li key={p}>
              <span className="set-mark" aria-hidden="true"><ProviderMark provider={p} /></span>
              <span className="set-text">
                <strong>{name}</strong>
                <span className="muted fine">{linked ? t("providerLinked", { name }) : ready ? t("providerNotLinked") : t("providerOffShort")}</span>
              </span>
              {linked && <span className="chip ok">{t("connected")}</span>}
              {linked
                ? <button type="button" className="small" onClick={() => setAsking(p)}>{t("disconnectName", { name })}</button>
                : ready && <a className="btn small" href={`/v1/auth/oauth/${p}/start?intent=link`}>{t("connectName", { name })}</a>}
            </li>
          );
        })}
      </ul>
      {asking && (
        <Modal open size="sm" title={t("disconnectName", { name: PROVIDER_NAMES[asking] })} onClose={() => setAsking(null)}
          footer={
            <>
              <button type="button" onClick={() => setAsking(null)}>{t("cancel")}</button>
              <button type="button" className="danger-solid" onClick={() => disconnect(asking)}>{t("disconnectName", { name: PROVIDER_NAMES[asking] })}</button>
            </>
          }>
          <p>{t("disconnectAsk", { name: PROVIDER_NAMES[asking] })}</p>
        </Modal>
      )}
    </Row>
  );
}

/** Deleting the account for good. Asks again for the password (or the email, when there is none) so it cannot happen by a stray tap. */
function DeleteAccount({ me }: { me: Me }) {
  const [asking, setAsking] = useState(false);
  const [proof, setProof] = useState("");
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState("");
  const staff = me.role !== "student";

  async function remove() {
    setBusy(true);
    setProblem("");
    try {
      await api("/v1/me", { method: "DELETE", json: me.hasPassword ? { password: proof } : { confirmEmail: proof } });
      // eslint-disable-next-line @next/next/no-location-assign-relative-destination -- a full reload drops every bit of signed-in state
      window.location.href = "/login?deleted=1";
    } catch (e) {
      setProblem(e instanceof ApiProblem && e.problem.status === 409 ? e.message : e instanceof ApiProblem && e.problem.status === 422 ? t(me.hasPassword ? "deleteWrongPassword" : "deleteWrongEmail") : messageOf(e));
      setBusy(false);
    }
  }

  return (
    <Row id="del-h" title={t("deleteTitle")} help={t("deleteHelp")}>
      <ul className="set-bullets">
        <li>{t("deleteLoses")}</li>
        <li>{t(staff ? "deleteKeepsStaff" : "deleteKeepsStudent")}</li>
        {staff && <li>{t("deleteExportTip")}</li>}
      </ul>
      <button type="button" className="danger-solid" onClick={() => { setAsking(true); setProof(""); setProblem(""); }}>{t("deleteButton")}</button>
      {asking && (
        <Modal open size="sm" title={t("deleteTitle")} onClose={() => !busy && setAsking(false)}
          footer={
            <>
              <button type="button" onClick={() => setAsking(false)} disabled={busy}>{t("cancel")}</button>
              <button type="submit" form="delete-account" className="danger-solid" disabled={busy || !proof}>{busy ? t("working") : t("deleteConfirm")}</button>
            </>
          }>
          <form id="delete-account" onSubmit={(e) => { e.preventDefault(); void remove(); }}>
            <p>{t("deleteAsk")}</p>
            <label htmlFor="del-proof">{me.hasPassword ? t("currentPassword") : t("deleteTypeEmail", { email: me.email })}</label>
            <input id="del-proof" type={me.hasPassword ? "password" : "text"} autoComplete={me.hasPassword ? "current-password" : "off"} autoCapitalize="none" spellCheck={false}
              value={proof} onChange={(e) => setProof(e.target.value)} aria-invalid={problem ? true : undefined} aria-describedby={problem ? "del-err" : undefined} />
            {problem && <p id="del-err" className="notice" role="alert">{problem}</p>}
          </form>
        </Modal>
      )}
    </Row>
  );
}
