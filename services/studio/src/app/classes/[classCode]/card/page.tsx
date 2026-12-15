"use client";

import { use, useEffect, useState } from "react";
import QRCode from "qrcode";
import { t } from "@/i18n";
import { PageProblem } from "@/components/Blank";
import { Loading } from "@/components/common";
import { Icon } from "@/components/icons";
import { get } from "@/lib/web/api";
import { classTone } from "@/lib/web/classTheme";
import type { ClassView } from "@/lib/types";
import { Breadcrumb, ToastProvider, useToast } from "@/components/ui";
import "../../../pages.css";

const LEARNER_ORIGIN = process.env.NEXT_PUBLIC_LEARNER_ORIGIN ?? "http://localhost:5105";

export default function ClassCardPage({ params }: { params: Promise<{ classCode: string }> }) {
  const { classCode } = use(params);
  return <ToastProvider><ClassCard classCode={classCode} /></ToastProvider>;
}

/** A printable class card (plan 5.5): the code, a QR code and three steps, to stick on the classroom wall or send home. */
function ClassCard({ classCode }: { classCode: string }) {
  const toast = useToast();
  const [cls, setCls] = useState<ClassView | null>(null);
  const [qr, setQr] = useState("");
  const [error, setError] = useState<unknown>(null);
  const url = LEARNER_ORIGIN;
  useEffect(() => { get<ClassView>(`/v1/classes/${classCode}`).then(setCls).catch(setError); }, [classCode]);
  useEffect(() => { QRCode.toDataURL(url, { margin: 1, width: 480 }).then(setQr).catch(() => setQr("")); }, [url]);
  if (!cls) return error ? <PageProblem error={error} /> : <div className="page"><Loading /></div>;
  const copy = (text: string) => void navigator.clipboard?.writeText(text).then(() => toast(t("copied")));
  return (
    <div className="page card-page">
      <div className="no-print">
        <Breadcrumb items={[{ href: "/", label: t("navClasses") }, { href: `/classes/${classCode}`, label: cls.name }, { label: t("cardLink") }]} />
      </div>
      <div className="cc-layout">
        <article className={`class-card tone-${classTone(cls.grade)}`} aria-labelledby="cc-h">
          <header>
            <h1 id="cc-h">{cls.name}</h1>
            <p>{cls.subject} · {t("gradeN", { n: cls.grade })}</p>
          </header>
          <div className="class-card-body">
            <div className="cc-scan">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              {qr && <img src={qr} alt={t("qrAlt")} width={220} height={220} />}
              <p className="fine muted">{url}</p>
            </div>
            <div>
              <p className="muted cc-label">{t("classCode")}</p>
              <p className="code-big" aria-label={cls.classCode.split("").join(" ")}>{cls.classCode}</p>
              <ol>
                <li>{t("cardStep1")}</li>
                <li>{t("cardStep2")}</li>
                <li>{t("cardStep3")}</li>
              </ol>
            </div>
          </div>
          <p className="fine cc-privacy">{t("cardPrivacy")}</p>
        </article>

        <aside className="card no-print cc-side" aria-labelledby="share-h">
          <h2 id="share-h">{t("cardShare")}</h2>
          <p className="muted">{t("cardShareHelp")}</p>
          <button type="button" className="primary" onClick={() => window.print()}><Icon name="printer" size={18} />{t("cardPrint")}</button>
          <button type="button" onClick={() => copy(cls.classCode)}>{t("copyCode")}</button>
          <button type="button" onClick={() => copy(url)}>{t("copyLink")}</button>
          <p className="hint">{t("cardPdfTip")}</p>
        </aside>
      </div>
    </div>
  );
}
