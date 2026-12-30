"use client";

/** Paper for the classroom and the things to share: the class card, what students have now and how a chapter gets to them. */
import Link from "next/link";
import QRCode from "qrcode";
import { useEffect, useState, type CSSProperties } from "react";
import { t } from "@/i18n";
import { Loading } from "@/components/common";
import { Art, coverFrom, coverVars, subjectCover } from "@/components/flow/Cover";
import { Icon } from "@/components/icons";
import { Breadcrumb, Pagination, ToastProvider, useToast, usePaged } from "@/components/ui";
import { useMe } from "@/lib/web/me";
import { useOverview } from "@/lib/web/overview";
import "./resources.css";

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
  const [picked, setPicked] = useState("");
  useEffect(() => { QRCode.toDataURL(LEARNER_ORIGIN, { margin: 1, width: 320 }).then(setQr).catch(() => setQr("")); }, []);
  const live = (data?.chapters ?? []).filter((c) => c.publishedVersion);
  const published = usePaged(live, PER_PAGE);
  if (!data) return <div className="page"><Loading /></div>;
  const cls = data.classes.find((c) => c.classCode === picked) ?? data.classes[0];
  const classOf = new Map(data.classes.map((c) => [c.classCode, c]));
  const address = LEARNER_ORIGIN.replace(/^https?:\/\//, "");

  return (
    <div className="page resources-page">
      <Breadcrumb items={[{ label: t("navResources") }]} />
      <header className="a-head">
        <div>
          <h1>{t("navResources")}</h1>
          <p>{t("resourcesHelp")}</p>
        </div>
      </header>

      <div className="res-cols">
        <section className="a-card a-in" style={{ "--i": 1 } as CSSProperties} aria-labelledby="card-h">
          <div className="a-card-head">
            <h2 id="card-h">{t("studentsStart")}</h2>
            {data.classes.length > 1 && (
              <select className="a-end" aria-label={t("classCards")} value={cls.classCode} onChange={(e) => setPicked(e.target.value)}>
                {data.classes.map((c) => <option key={c.classCode} value={c.classCode}>{c.name}</option>)}
              </select>
            )}
          </div>
          <div className="res-paper" style={coverVars(subjectCover(cls?.subject ?? ""))}>
            <div className="res-paper-top">
              <Art name={subjectCover(cls?.subject ?? "").art} />
              <div><b>{cls?.name ?? "eLearn"}</b><small>{cls ? `${cls.subject} · ${t("gradeN", { n: cls.grade })}` : t("classesEmpty")}</small></div>
            </div>
            <div className="res-paper-mid">
              <figure>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                {qr && <img src={qr} alt={t("qrAlt")} width={132} height={132} />}
                <figcaption>{address}</figcaption>
              </figure>
              <ol>{[1, 2, 3].map((n) => <li key={n}>{t(`cardStep${n}` as "cardStep1")}</li>)}</ol>
            </div>
            {cls && <p className="res-paper-code">{t("classCode")} <b>{cls.classCode}</b></p>}
          </div>
          <div className="res-acts">
            {cls && <Link className="btn primary" href={`/classes/${cls.classCode}/card`}><Icon name="printer" size={16} />{t("cardPrint")}</Link>}
            <button type="button" onClick={() => void navigator.clipboard?.writeText(LEARNER_ORIGIN).then(() => toast(t("copied")))}>{t("copyLink")}</button>
            <a className="btn" href={LEARNER_ORIGIN} target="_blank" rel="noreferrer">{t("openLearnerApp")}<Icon name="external" size={16} /></a>
          </div>
        </section>

        <div className="res-side">
          <section className="a-card a-in" style={{ "--i": 2 } as CSSProperties} aria-labelledby="live-h">
            <h2 id="live-h">{t("liveChapters")}</h2>
            <p className="muted">{t("liveHelp")}</p>
            {live.length === 0 ? (
              <div className="a-empty"><Art name="book" /><h3>{t("liveNone")}</h3><p>{t("liveNoneHelp")}</p><Link className="btn" href="/">{t("navClasses")}</Link></div>
            ) : (
              <ul className="a-list">
                {published.visible.map((c) => {
                  const cover = coverFrom(c.cover) ?? subjectCover(classOf.get(c.classCode)?.subject ?? "");
                  return (
                    <li key={`${c.classCode}/${c.chapterId}`}>
                      <span className="a-cover" style={coverVars(cover)} aria-hidden="true"><Art name={cover.art} /></span>
                      <div>
                        <b>{c.title}</b>
                        <small>{classOf.get(c.classCode)?.name} · {t("versionN", { v: c.publishedVersion! })}</small>
                      </div>
                      <Link className="btn small" href={`/classes/${c.classCode}/chapters/${c.chapterId}/published`}><Icon name="eye" size={16} />{t("view")}<span className="sr-only">: {c.title}</span></Link>
                    </li>
                  );
                })}
              </ul>
            )}
            <Pagination label={t("liveChapters")} page={published.page} pageSize={PER_PAGE} total={live.length} onPage={published.setPage} />
          </section>

          <section className="a-card a-in" style={{ "--i": 3 } as CSSProperties} aria-labelledby="how-h">
            <h2 id="how-h">{t("howItWorks")}</h2>
            <ol className="res-flow">{[1, 2, 3, 4, 5].map((n) => <li key={n}><span aria-hidden="true">{n}</span>{t(`howStep${n}` as "howStep1")}</li>)}</ol>
          </section>

          {me?.role === "admin" && (
            <section className="a-card res-admin a-in" style={{ "--i": 4 } as CSSProperties} aria-labelledby="acc-h">
              <div>
                <h2 id="acc-h">{t("adminTitle")}</h2>
                <p className="muted">{t("importHelp")}</p>
              </div>
              <Link className="btn" href="/admin"><Icon name="accounts" size={18} />{t("adminTitle")}</Link>
            </section>
          )}
        </div>
      </div>
    </div>
  );
}
