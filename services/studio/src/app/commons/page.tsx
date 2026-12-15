"use client";

import Link from "next/link";
import { useState } from "react";
import { t } from "@/i18n";
import { Blank } from "@/components/Blank";
import { Icon } from "@/components/icons";
import { Breadcrumb, Pagination, usePaged } from "@/components/ui";
import { useOverview } from "@/lib/web/overview";
import "../pages.css";

const SAMPLES = [
  { id: "photosynthesis", en: "photosynthesis", hi: "प्रकाश संश्लेषण", who: "Sample teacher A" },
  { id: "chlorophyll", en: "chlorophyll", hi: "क्लोरोफिल", who: "Sample teacher B" },
  { id: "stomata", en: "stomata", hi: "रंध्र", who: "Sample teacher A" },
];

const PER_PAGE = 8;
/** A chapter has a glossary to open once it has a draft. */
const HAS_DRAFT = ["draft_ready", "in_review", "approved", "building", "built", "published"];

/** Mockup tier: the shared terms are bundled samples, with no network request, and nothing leaves the studio. */
export default function Commons() {
  const { data } = useOverview();
  const [search, setSearch] = useState("");
  const needle = search.trim().toLowerCase();
  const found = SAMPLES.filter((s) => !needle || `${s.en} ${s.hi}`.toLowerCase().includes(needle));
  const own = (data?.chapters ?? []).filter((c) => HAS_DRAFT.includes(c.status));
  const paged = usePaged(own, PER_PAGE);
  const names = new Map(data?.classes.map((c) => [c.classCode, c.name]));

  return (
    <div className="page commons-page">
      <Breadcrumb items={[{ label: t("navCommons") }]} />
      <header className="page-head">
        <div>
          <h1>{t("commonsTitle")}</h1>
          <p className="muted">{t("commonsHelp")}</p>
        </div>
        <span className="chip warn">{t("commonsBadge")}</span>
      </header>

      <div className="com-cols">
        <section className="card" aria-labelledby="terms-h">
          <div className="com-bar">
            <h2 id="terms-h">{t("commonsSamples")}</h2>
            <div className="search">
              <label htmlFor="term-search" className="sr-only">{t("commonsSearch")}</label>
              <span className="search-icon" aria-hidden="true"><Icon name="search" size={18} /></span>
              <input id="term-search" type="search" placeholder={t("commonsSearch")} value={search} onChange={(e) => setSearch(e.target.value)} />
            </div>
            <p className="result-count" role="status">{t("resultCount", { n: found.length, total: SAMPLES.length })}</p>
          </div>
          {found.length === 0 ? <Blank icon="search" title={t("commonsNoMatch")} /> : (
            <ul className="com-terms">
              {found.map((s) => (
                <li key={s.id}>
                  <span className="com-hi" lang="hi">{s.hi}</span>
                  <strong>{s.en}</strong>
                  <span className="muted fine">{t("attribution", { who: s.who })}</span>
                </li>
              ))}
            </ul>
          )}
          <div className="com-share">
            <button disabled aria-describedby="share-note">{t("commonsShare")}</button>
            <p id="share-note" className="hint">{t("commonsShareNote")}</p>
          </div>
        </section>

        <section className="card" aria-labelledby="own-h">
          <h2 id="own-h">{t("commonsOwn")}</h2>
          <p className="muted">{t("commonsOwnHelp")}</p>
          {own.length === 0 ? <Blank icon="glossary" title={t("commonsOwnNone")} actions={<Link className="btn" href="/">{t("navClasses")}</Link>} /> : (
            <ul className="res-list">
              {paged.visible.map((c) => (
                <li key={`${c.classCode}/${c.chapterId}`}>
                  <span className="res-tile plain-tile" aria-hidden="true"><Icon name="glossary" size={18} /></span>
                  <span className="res-text">
                    <strong>{c.title}</strong>
                    <span className="muted fine">{names.get(c.classCode)}</span>
                  </span>
                  <Link className="btn small" href={`/classes/${c.classCode}/chapters/${c.chapterId}?panel=review&tab=glossary`}>{t("open")}<span className="sr-only">: {c.title}</span></Link>
                </li>
              ))}
            </ul>
          )}
          <Pagination label={t("commonsOwn")} page={paged.page} pageSize={PER_PAGE} total={own.length} onPage={paged.setPage} />
        </section>
      </div>
    </div>
  );
}
