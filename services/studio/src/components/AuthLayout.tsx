"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { HeroArt } from "@/components/HeroArt";
import { BrandMark, Icon } from "@/components/icons";
import { Modal } from "@/components/ui";
import { get } from "@/lib/web/api";
import { LocaleProvider, LOCALES, useLocale, useT, type Locale } from "@/lib/web/locale";

type Health = { services?: { pipeline: "ok" | "down"; registry: "ok" | "down" } };

/** Whether the studio and the services behind it answer, asked once when the page opens. */
function SystemStatus() {
  const t = useT();
  const [state, setState] = useState<"checking" | "ok" | "drafting" | "publishing" | "offline">("checking");
  useEffect(() => {
    get<Health>("/v1/health?services=1")
      .then((h) => setState(h.services?.pipeline === "down" ? "drafting" : h.services?.registry === "down" ? "publishing" : "ok"))
      .catch(() => setState("offline"));
  }, []);
  const key = ({ checking: "statusChecking", ok: "statusAllOk", drafting: "statusNoDrafting", publishing: "statusNoPublishing", offline: "statusOffline" } as const)[state];
  return <span className={`sys-status ${state}`} role="status"><span aria-hidden="true" />{t(key)}</span>;
}

function LanguagePicker() {
  const t = useT();
  const { locale, setLocale } = useLocale();
  return (
    <span className="lang-pick">
      <Icon name="globe" size={18} />
      <select aria-label={t("language")} value={locale} onChange={(e) => setLocale(e.target.value as Locale)}>
        {LOCALES.map(([code, label]) => <option key={code} value={code} lang={code}>{label}</option>)}
      </select>
    </span>
  );
}

function HelpCenter() {
  const t = useT();
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" className="ghost" aria-haspopup="dialog" onClick={() => setOpen(true)}><Icon name="help" size={18} /> {t("helpCenter")}</button>
      {open && (
        <Modal open size="sm" title={t("signInHelpTitle")} onClose={() => setOpen(false)} footer={<button type="button" className="primary" onClick={() => setOpen(false)}>{t("done")}</button>}>
          <ul className="confirm-list">
            <li>{t("signInHelpAccount")}</li>
            <li>{t("signInHelpForgot")}</li>
            <li>{t("signInHelpStudents")}</li>
          </ul>
        </Modal>
      )}
    </>
  );
}

function Frame({ brand, children }: { brand: { name: string; badge: string; tagline: string }; children: React.ReactNode }) {
  const t = useT();
  const { locale } = useLocale();
  return (
    <div className="auth" lang={locale}>
      <header className="auth-top">
        <Link className="auth-brand" href="/welcome">
          <BrandMark size={44} />
          <span><strong lang="en">{brand.name} <em className="ai-badge">{brand.badge}</em></strong><small>{locale === "en" ? brand.tagline : t("authTagline")}</small></span>
        </Link>
        <span className="auth-tools">
          <LanguagePicker />
          <HelpCenter />
          <SystemStatus />
        </span>
      </header>
      {/* One background under both halves: light behind the form, flowing into the dark side. No dividing line. */}
      <div className="auth-body">
        <svg className="auth-wave" viewBox="0 0 1000 600" preserveAspectRatio="none" aria-hidden="true" focusable="false">
          <path className="wave-mist" d="M0 330C140 290 250 390 370 380C470 372 480 250 580 120L580 0H470C440 150 380 250 270 250C170 250 90 210 0 230Z" />
          <path className="wave-rose" d="M330 600C420 520 440 430 470 310C500 180 560 90 640 0H560C480 100 450 210 420 320C390 440 330 520 240 600Z" />
          <path className="wave-violet" d="M400 600C500 500 480 380 540 260C590 160 640 80 700 0H640C560 90 530 180 490 300C450 430 430 520 340 600Z" />
          <path className="wave-sky" d="M470 600C540 480 520 400 570 300C610 210 660 160 720 140C640 160 580 230 540 320C500 420 500 500 410 600Z" />
        </svg>
        <main id="main" tabIndex={-1} className="auth-main">{children}</main>
        <HeroArt />
      </div>
    </div>
  );
}

/** The frame of the signed-out pages: the form on the left, what eLearn does on the right. */
export function AuthLayout(props: { brand: { name: string; badge: string; tagline: string }; children: React.ReactNode }) {
  return <LocaleProvider><Frame {...props} /></LocaleProvider>;
}

/** The card around a signed-out form. */
export function AuthCard({ strip, badge, title, help, children }: { strip: string; badge?: string; title: string; help?: string; children: React.ReactNode }) {
  const t = useT();
  return (
    <section className="auth-card" aria-labelledby="auth-h">
      <p className="auth-strip">{strip}</p>
      <div className="auth-card-body">
        <span className="auth-badge">{badge ?? t("signInFor")}</span>
        <h1 id="auth-h">{title}</h1>
        {help && <p className="muted auth-help">{help}</p>}
        {children}
      </div>
    </section>
  );
}
