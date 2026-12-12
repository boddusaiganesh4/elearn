"use client";

import { use, useEffect, useState } from "react";
import QRCode from "qrcode";
import { t } from "@/i18n";
import { ErrorAlert, Loading } from "@/components/common";
import { get } from "@/lib/web/api";
import type { ClassView } from "@/lib/types";
import { Breadcrumb } from "@/components/ui";

const LEARNER_ORIGIN = process.env.NEXT_PUBLIC_LEARNER_ORIGIN ?? "http://localhost:5105";

/** A printable class card (plan 5.5): the code, a QR code and three steps, to stick on the classroom wall or send home. */
export default function ClassCard({ params }: { params: Promise<{ classCode: string }> }) {
  const { classCode } = use(params);
  const [cls, setCls] = useState<ClassView | null>(null);
  const [qr, setQr] = useState("");
  const [error, setError] = useState<unknown>(null);
  const url = LEARNER_ORIGIN;
  useEffect(() => { get<ClassView>(`/v1/classes/${classCode}`).then(setCls).catch(setError); }, [classCode]);
  useEffect(() => { QRCode.toDataURL(url, { margin: 1, width: 480 }).then(setQr).catch(() => setQr("")); }, [url]);
  if (!cls) return <div className="page">{error ? <ErrorAlert error={error} /> : <Loading />}</div>;
  return (
    <div className="page">
      <Breadcrumb items={[{ href: "/", label: t("navClasses") }, { href: `/classes/${classCode}`, label: cls.name }, { label: t("cardLink") }]} />
      <p className="no-print row card-actions">
        <button type="button" className="primary" onClick={() => window.print()}>{t("cardPrint")}</button>
      </p>
      <article className="class-card" aria-labelledby="cc-h">
        <h1 id="cc-h">{cls.name}</h1>
        <p className="muted">{cls.subject} · {t("gradeN", { n: cls.grade })}</p>
        <div className="class-card-body">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          {qr && <img src={qr} alt={t("qrAlt")} width={240} height={240} />}
          <div>
            <p className="muted">{t("classCode")}</p>
            <p className="code-big" aria-label={cls.classCode.split("").join(" ")}>{cls.classCode}</p>
            <ol>
              <li>{t("cardStep1")}</li>
              <li>{t("cardStep2")}</li>
              <li>{t("cardStep3")}</li>
            </ol>
            <p className="fine muted">{url}</p>
          </div>
        </div>
        <p className="fine">{t("cardPrivacy")}</p>
      </article>
    </div>
  );
}
