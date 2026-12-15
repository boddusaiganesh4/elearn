"use client";

import Link from "next/link";
import QRCode from "qrcode";
import { useEffect, useState } from "react";
import { t } from "@/i18n";
import { Blank } from "@/components/Blank";
import { Loading } from "@/components/common";
import { Icon } from "@/components/icons";
import { Breadcrumb, Pagination, ToastProvider, useToast, usePaged } from "@/components/ui";
import { classTone } from "@/lib/web/classTheme";
import { useMe } from "@/lib/web/me";
import { useOverview } from "@/lib/web/overview";
import "../pages.css";

const LEARNER_ORIGIN = process.env.NEXT_PUBLIC_LEARNER_ORIGIN ?? "http://localhost:5105";
const PER_PAGE = 6;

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
  const published = usePaged(live, PER_PAGE);
  const cards = usePaged(data?.classes ?? [], PER_PAGE);
  if (!data) return <div className="page"><Loading /></div>;
  const names = new Map(data.classes.map((c) => [c.classCode, c.name]));

  return (
    <div className="page resources-page">
      <Breadcrumb items={[{ label: t("navResources") }]} />
      <header className="page-head">
        <div>
          <h1>{t("navResources")}</h1>
          <p className="muted">{t("resourcesHelp")}</p>
        </div>
      </header>

      <section className="card res-start" aria-labelledby="app-h">
        <div>
          <h2 id="app-h">{t("studentsStart")}</h2>
          <ol className="res-steps">{[1, 2, 3].map((n) => <li key={n}>{t(`cardStep${n}` as "cardStep1")}</li>)}</ol>
          <p className="row">
            <a className="btn primary" href={LEARNER_ORIGIN} target="_blank" rel="noreferrer">{t("openLearnerApp")}<Icon name="external" size={16} /></a>
            <button type="button" onClick={() => void navigator.clipboard?.writeText(LEARNER_ORIGIN).then(() => toast(t("copied")))}>{t("copyLink")}</button>
          </p>
        </div>
        <figure className="res-qr">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          {qr && <img src={qr} alt={t("qrAlt")} width={168} height={168} />}
          <figcaption className="muted fine">{LEARNER_ORIGIN.replace(/^https?:\/\//, "")}</figcaption>
        </figure>
      </section>

      <section aria-labelledby="how-h">
        <h2 id="how-h">{t("howItWorks")}</h2>
        <ol className="res-flow">{[1, 2, 3, 4, 5].map((n) => <li key={n} className="card"><span className="res-num" aria-hidden="true">{n}</span>{t(`howStep${n}` as "howStep1")}</li>)}</ol>
      </section>

      <div className="res-cols">
        <section className="card" aria-labelledby="cards-h">
          <h2 id="cards-h">{t("classCards")}</h2>
          <p className="muted">{t("classCardsHelp")}</p>
          {data.classes.length === 0 ? <Blank icon="classes" title={t("classesEmpty")} /> : (
            <ul className="res-list">
              {cards.visible.map((c) => (
                <li key={c.classCode} className={`tone-${classTone(c.grade)}`}>
                  <span className="res-tile" aria-hidden="true">{c.grade}</span>
                  <span className="res-text">
                    <strong>{c.name}</strong>
                    <span className="muted fine">{c.subject} · {c.classCode}</span>
                  </span>
                  <Link className="btn small" href={`/classes/${c.classCode}/card`}><Icon name="printer" size={16} />{t("cardOpen")}<span className="sr-only">: {c.name}</span></Link>
                </li>
              ))}
            </ul>
          )}
          <Pagination label={t("classCards")} page={cards.page} pageSize={PER_PAGE} total={data.classes.length} onPage={cards.setPage} />
        </section>

        <section className="card" aria-labelledby="live-h">
          <h2 id="live-h">{t("liveChapters")}</h2>
          <p className="muted">{t("liveHelp")}</p>
          {live.length === 0 ? (
            <Blank icon="eye" title={t("liveNone")} actions={<Link className="btn" href="/">{t("navClasses")}</Link>}><p>{t("liveNoneHelp")}</p></Blank>
          ) : (
            <ul className="res-list">
              {published.visible.map((c) => (
                <li key={`${c.classCode}/${c.chapterId}`}>
                  <span className="res-tile plain-tile" aria-hidden="true"><Icon name="file" size={18} /></span>
                  <span className="res-text">
                    <strong>{c.title}</strong>
                    <span className="muted fine">{names.get(c.classCode)} · {t("versionN", { v: c.publishedVersion! })}</span>
                  </span>
                  <Link className="btn small" href={`/classes/${c.classCode}/chapters/${c.chapterId}/published`}>{t("view")}<span className="sr-only">: {c.title}</span></Link>
                </li>
              ))}
            </ul>
          )}
          <Pagination label={t("liveChapters")} page={published.page} pageSize={PER_PAGE} total={live.length} onPage={published.setPage} />
        </section>
      </div>

      {me?.role === "admin" && (
        <section className="card res-admin" aria-labelledby="acc-h">
          <div>
            <h2 id="acc-h">{t("adminTitle")}</h2>
            <p className="muted">{t("importHelp")}</p>
          </div>
          <Link className="btn" href="/admin"><Icon name="accounts" size={18} />{t("adminTitle")}</Link>
        </section>
      )}
    </div>
  );
}
