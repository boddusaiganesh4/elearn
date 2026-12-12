"use client";

import Link from "next/link";
import QRCode from "qrcode";
import { useEffect, useState } from "react";
import { t } from "@/i18n";
import { Loading } from "@/components/common";
import { Icon } from "@/components/icons";
import { Breadcrumb, Pagination, ToastProvider, useToast, usePaged } from "@/components/ui";
import { classTone } from "@/lib/web/classTheme";
import { useMe } from "@/lib/web/me";
import { useOverview } from "@/lib/web/overview";

const LEARNER_ORIGIN = process.env.NEXT_PUBLIC_LEARNER_ORIGIN ?? "http://localhost:5105";
const PER_PAGE = 8;

export default function ResourcesPage() {
  return <ToastProvider><Resources /></ToastProvider>;
}

function Resources() {
  const me = useMe();
  const toast = useToast();
  const { data } = useOverview();
  const [qr, setQr] = useState("");
  useEffect(() => { QRCode.toDataURL(LEARNER_ORIGIN, { margin: 1, width: 320 }).then(setQr).catch(() => setQr("")); }, []);
  const live = (data?.chapters ?? []).filter((c) => c.publishedVersion);
  const paged = usePaged(live, PER_PAGE);
  if (!data) return <div className="page"><Loading /></div>;
  const names = new Map(data.classes.map((c) => [c.classCode, c.name]));

  return (
    <div className="page">
      <Breadcrumb items={[{ label: t("navResources") }]} />
      <header className="page-head">
        <div>
          <h1>{t("navResources")}</h1>
          <p className="muted">{t("resourcesHelp")}</p>
        </div>
      </header>

      <div className="dash-grid">
        <section className="card" aria-labelledby="how-h">
          <h2 id="how-h">{t("howItWorks")}</h2>
          <ol className="help-steps">{[1, 2, 3, 4, 5].map((n) => <li key={n}>{t(`howStep${n}` as "howStep1")}</li>)}</ol>
        </section>

        <section className="card share-card" aria-labelledby="app-h">
          <div className="share-text">
            <h2 id="app-h">{t("learnerApp")}</h2>
            <p className="muted">{t("cardStep2")}</p>
            <p className="row">
              <a className="btn" href={LEARNER_ORIGIN} target="_blank" rel="noreferrer">{LEARNER_ORIGIN.replace(/^https?:\/\//, "")}<Icon name="external" size={16} /></a>
              <button type="button" onClick={() => void navigator.clipboard?.writeText(LEARNER_ORIGIN).then(() => toast(t("copied")))}>{t("copy")}<span className="sr-only"> {t("learnerApp")}</span></button>
            </p>
          </div>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          {qr && <img className="qr" src={qr} alt={t("qrAlt")} />}
        </section>

        <section className="card" aria-labelledby="cards-h">
          <h2 id="cards-h">{t("classCards")}</h2>
          <p className="muted">{t("classCardsHelp")}</p>
          {data.classes.length === 0 ? <p>{t("classesEmpty")}</p> : (
            <ul className="link-list">
              {data.classes.map((c) => (
                <li key={c.classCode} className={`tone-${classTone(c.grade)}`}>
                  <Link href={`/classes/${c.classCode}/card`}><span className="swatch" aria-hidden="true" />{c.name}</Link>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="card" aria-labelledby="live-h">
          <h2 id="live-h">{t("liveChapters")}</h2>
          {live.length === 0 ? <p className="muted">{t("liveNone")}</p> : (
            <ul className="link-list">
              {paged.visible.map((c) => (
                <li key={`${c.classCode}/${c.chapterId}`}>
                  <Link href={`/classes/${c.classCode}/chapters/${c.chapterId}/published`}>{c.title}</Link>
                  <small className="muted">{names.get(c.classCode)} · {t("versionN", { v: c.publishedVersion! })}</small>
                </li>
              ))}
            </ul>
          )}
          <Pagination label={t("liveChapters")} page={paged.page} pageSize={PER_PAGE} total={live.length} onPage={paged.setPage} />
        </section>

        {me?.role === "admin" && (
          <section className="card" aria-labelledby="acc-h">
            <h2 id="acc-h">{t("adminTitle")}</h2>
            <p className="muted">{t("importHelp")}</p>
            <Link className="btn" href="/admin">{t("adminTitle")}</Link>
          </section>
        )}
      </div>
    </div>
  );
}
