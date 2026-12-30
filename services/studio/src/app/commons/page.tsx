"use client";

import Link from "next/link";
import { Suspense, useCallback, useEffect, useState, type CSSProperties } from "react";
import { t } from "@/i18n";
import { Blank } from "@/components/Blank";
import { ErrorAlert, Loading } from "@/components/common";
import { Art, coverFrom, coverVars, subjectCover } from "@/components/flow/Cover";
import { Icon, type IconName } from "@/components/icons";
import { Breadcrumb, Modal, Pagination, ScrollArea, Tabs, ToastProvider, fullDate, usePaged, useToast } from "@/components/ui";
import { api, chapterPath, del, get, messageOf, post, put } from "@/lib/web/api";
import { languageName } from "@/lib/languages";
import { useMe } from "@/lib/web/me";
import { useOverview } from "@/lib/web/overview";
import { useUrlParam } from "@/lib/web/urlState";
import type { Commons, CommonsCandidate, CommonsChapter, CommonsTerm } from "@/lib/types";
import "./commons.css";

const TABS = ["all", "verified", "saved", "mine"] as const;
type Tab = (typeof TABS)[number];
type View = "grid" | "list" | "compact";
type Sort = "used" | "new" | "az";

const TERMS_PER_PAGE = 12;
const CHAPTERS_PER_PAGE = 8;
const WEEK_MS = 7 * 24 * 3600 * 1000;
const SUBJECT_INKS = ["#15803d", "#7c3aed", "#b45309", "#0e7490", "#be185d", "#1d4ed8"];
const KNOWN_INKS: Record<string, string> = { biology: "#15803d", science: "#15803d", physics: "#7c3aed", chemistry: "#b45309", mathematics: "#0e7490" };

/** The same subject always gets the same colour. */
function subjectInk(subject: string) {
  const known = KNOWN_INKS[subject.toLowerCase()];
  if (known) return known;
  let h = 0;
  for (const c of subject.toLowerCase()) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  return SUBJECT_INKS[h % SUBJECT_INKS.length];
}

function Bars({ values }: { values: number[] }) {
  const max = Math.max(1, ...values);
  const w = 11;
  return (
    <svg className="com-spark" width={values.length * w} height="44" viewBox={`0 0 ${values.length * w} 44`} aria-hidden="true" focusable="false">
      {values.map((v, i) => {
        const h = Math.max(4, (v / max) * 42);
        return <rect key={i} x={i * w + 2} y={44 - h} width={w - 4} height={h} rx="2.5" fill="currentColor" opacity={v === max ? 1 : 0.38} />;
      })}
    </svg>
  );
}

function Line({ values }: { values: number[] }) {
  const max = Math.max(1, ...values);
  const step = 80 / Math.max(1, values.length - 1);
  const pts = values.map((v, i) => `${(i * step).toFixed(1)},${(38 - (v / max) * 32).toFixed(1)}`);
  return (
    <svg className="com-spark" width="86" height="44" viewBox="-3 0 86 44" aria-hidden="true" focusable="false">
      <polygon points={`0,44 ${pts.join(" ")} 80,44`} fill="currentColor" opacity="0.1" />
      <polyline points={pts.join(" ")} fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
      <circle cx="80" cy={pts[pts.length - 1].split(",")[1]} r="3.2" fill="currentColor" />
    </svg>
  );
}

function StatCard({ tone, icon, label, value, sub, chart }: { tone: string; icon: IconName; label: string; value: string | number; sub: string; chart?: React.ReactNode }) {
  return (
    <li className={tone}>
      <span className="com-stat-icon" aria-hidden="true"><Icon name={icon} size={22} /></span>
      <span className="com-stat-text"><span>{label}</span><strong>{value}</strong>{sub && <small>{sub}</small>}</span>
      {chart}
    </li>
  );
}

function Stats({ data }: { data: Commons }) {
  const { terms, chapters } = data;
  const [now] = useState(() => Date.now());
  const perWeek = Array.from({ length: 7 }, () => 0);
  const checkedPerWeek = Array.from({ length: 7 }, () => 0);
  const subjects = new Map<string, number>();
  const languages = new Map<string, number>();
  for (const x of terms) {
    subjects.set(x.subject, (subjects.get(x.subject) ?? 0) + 1);
    languages.set(x.language, (languages.get(x.language) ?? 0) + 1);
    // Running totals: a term shared before the first week shown counts in every bar.
    const first = Math.max(0, 6 - Math.floor((now - new Date(x.sharedAt).getTime()) / WEEK_MS));
    for (let i = first; i < 7; i++) {
      perWeek[i]++;
      if (x.verified) checkedPerWeek[i]++;
    }
  }
  const verified = terms.filter((x) => x.verified).length;
  const share = terms.length ? Math.round((verified / terms.length) * 1000) / 10 : 0;
  const reviewed = chapters.filter((c) => c.terms > 0 && c.locked === c.terms).length;
  const subjectLine = [...subjects].sort((a, b) => b[1] - a[1]).slice(0, 4).map(([s, n]) => `${s} ${n}`).join(" · ");
  const langs = [...languages].sort((a, b) => b[1] - a[1]);
  return (
    <ul className="com-stats" aria-label={t("summary")}>
      <StatCard tone="blue" icon="glossary" label={t("comStatTerms")} value={terms.length} sub={subjectLine || t("comStatTermsNone")} chart={terms.length > 0 && <Bars values={perWeek} />} />
      <StatCard tone="violet" icon="translate" label={t("comStatLanguages")} value={langs.length} sub={langs.slice(0, 5).map(([c]) => languageName(c)).join(", ") || t("comStatLanguagesNone")} chart={langs.length > 0 && <Bars values={langs.slice(0, 7).map(([, n]) => n)} />} />
      <StatCard tone="green" icon="check" label={t("comStatVerified")} value={terms.length ? `${verified} (${share}%)` : 0} sub={t("comStatVerifiedSub")} chart={verified > 0 && <Line values={checkedPerWeek} />} />
      <StatCard tone="blue" icon="classes" label={t("comOwn")} value={chapters.length} sub={t("comStatOwnSub", { done: reviewed, open: chapters.length - reviewed })} />
    </ul>
  );
}

function TermCard({ term, onSave, onAdd, onDetails }: { term: CommonsTerm; onSave: () => void; onAdd: () => void; onDetails: () => void }) {
  return (
    <li className="com-term" style={coverVars(subjectCover(term.subject))}>
      <div className="com-word">
        <h3 lang={term.language}>{term.localized}</h3>
        <p lang="en">{term.en}</p>
      </div>
      <button type="button" className="com-save" aria-pressed={term.saved} aria-label={t("comSaveTerm", { term: term.en })} title={term.saved ? t("comUnsave") : t("comSave")} onClick={onSave}>
        <Icon name="bookmark" size={20} />
      </button>
      <div className="com-chips">
        <span className="com-chip" style={{ "--chip": subjectInk(term.subject) } as CSSProperties}>{t("comSubjectGrade", { subject: term.subject, grade: term.grade })}</span>
        <span className="com-chip" style={{ "--chip": "var(--primary)" } as CSSProperties}>{t("comLanguage", { name: languageName(term.language) })}</span>
      </div>
      <p className="com-def" lang={term.language}>{term.definition}</p>
      <p className="com-meta">{t("comUsage", { chapters: term.usage.chapters, times: term.usage.occurrences })}</p>
      <p className="com-who">{term.verified ? <><b><Icon name="check" size={16} />{t("comVerified")}</b> · {term.sharedBy}</> : t("comSharedBy", { who: term.sharedBy })}</p>
      <div className="com-acts">
        <button type="button" onClick={onAdd}>{t("comAdd")}<span className="sr-only">: {term.en}</span></button>
        <button type="button" onClick={onDetails}>{t("comDetails")}<span className="sr-only">: {term.en}</span></button>
      </div>
    </li>
  );
}

function AddModal({ term, chapters, onClose, onAdded }: { term: CommonsTerm; chapters: CommonsChapter[]; onClose: () => void; onAdded: () => void }) {
  const toast = useToast();
  const options = chapters.filter((c) => c.canAdd && c.language === term.language);
  const idOf = (c: CommonsChapter) => `${c.classCode}/${c.chapterId}`;
  const [pick, setPick] = useState(options.length ? idOf(options[0]) : "");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>(null);
  async function add() {
    const c = options.find((x) => idOf(x) === pick);
    if (!c) return;
    setBusy(true); setError(null);
    try {
      await post(`${chapterPath(c.classCode, c.chapterId)}/draft/quick-edit`, { kind: "glossary_add", commonsTermId: term.id });
      toast(t("comAdded", { term: term.en, chapter: c.title }));
      onAdded();
      onClose();
    } catch (e) { setError(e); setBusy(false); }
  }
  return (
    <Modal open onClose={onClose} busy={busy} title={t("comAddTitle", { term: term.en })} description={<p>{t("comAddHelp")}</p>}
      footer={<><button type="button" disabled={busy} onClick={onClose}>{t("cancel")}</button><button type="button" className="primary" disabled={busy || !pick} onClick={() => void add()}>{t("comAdd")}</button></>}>
      <ErrorAlert error={error} />
      {options.length === 0 ? <p>{t("comAddNone", { language: languageName(term.language) })}</p> : (
        <ul className="com-modal-list">
          {options.map((c) => (
            <li key={idOf(c)}>
              <label>
                <input type="radio" name="com-add" value={idOf(c)} checked={pick === idOf(c)} onChange={() => { setPick(idOf(c)); setError(null); }} />
                <span><strong>{c.title}</strong><small>{c.className} · {t("comTermCount", { n: c.terms })}</small></span>
              </label>
            </li>
          ))}
        </ul>
      )}
    </Modal>
  );
}

function ShareModal({ items, onClose, onShared }: { items: CommonsCandidate[]; onClose: () => void; onShared: () => void }) {
  const toast = useToast();
  const keyOf = (x: CommonsCandidate) => `${x.classCode}/${x.chapterId}/${x.termId}`;
  const [picked, setPicked] = useState(() => new Set(items.map(keyOf)));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>(null);
  async function share() {
    setBusy(true); setError(null);
    try {
      const chosen = items.filter((x) => picked.has(keyOf(x))).slice(0, 200).map(({ classCode, chapterId, termId }) => ({ classCode, chapterId, termId }));
      const r = await post<{ shared: number }>("/v1/commons/terms", { items: chosen });
      toast(t("comShared", { n: r.shared }));
      onShared();
      onClose();
    } catch (e) { setError(e); setBusy(false); }
  }
  const toggle = (k: string) => setPicked((s) => {
    const next = new Set(s);
    if (!next.delete(k)) next.add(k);
    return next;
  });
  return (
    <Modal open onClose={onClose} busy={busy} size="lg" title={t("comShare")} description={<p>{t("comShareHelp")}</p>}
      footer={<><button type="button" disabled={busy} onClick={onClose}>{t("cancel")}</button><button type="button" className="primary" disabled={busy || !picked.size} onClick={() => void share()}>{t("comShareN", { n: picked.size })}</button></>}>
      <ErrorAlert error={error} />
      <label className="com-modal-all">
        <input type="checkbox" checked={picked.size === items.length} onChange={(e) => setPicked(new Set(e.target.checked ? items.map(keyOf) : []))} />
        {t("comSelectAll")}
      </label>
      <ul className="com-modal-list">
        {items.map((x) => (
          <li key={keyOf(x)}>
            <label>
              <input type="checkbox" checked={picked.has(keyOf(x))} onChange={() => toggle(keyOf(x))} />
              <span>
                <strong><span lang={x.language}>{x.localized}</span> · {x.en}</strong>
                <small lang={x.language}>{x.definition}</small>
                <small>{t("comFromChapter", { chapter: x.chapterTitle })}</small>
              </span>
            </label>
          </li>
        ))}
      </ul>
    </Modal>
  );
}

function DetailsModal({ term, onClose, onChanged, onSave }: { term: CommonsTerm; onClose: () => void; onChanged: () => void; onSave: () => void }) {
  const toast = useToast();
  const admin = useMe()?.role === "admin";
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>(null);
  async function run(work: () => Promise<unknown>, message: string, close = false) {
    setBusy(true); setError(null);
    try {
      await work();
      toast(message);
      if (close) onClose();
      onChanged();
    } catch (e) { setError(e); }
    setBusy(false);
  }
  return (
    <Modal open onClose={onClose} busy={busy} title={`${term.localized} · ${term.en}`}
      footer={<button type="button" disabled={busy} onClick={onClose}>{t("close")}</button>}>
      <div className="com-details">
        <ErrorAlert error={error} />
        <dl>
          <dt>{t("comDefinition")}</dt><dd lang={term.language}>{term.definition}</dd>
          {term.example && <><dt>{t("comExample")}</dt><dd lang={term.language}>{term.example}</dd></>}
          <dt>{t("comLanguageLabel")}</dt><dd>{languageName(term.language)}</dd>
          <dt>{t("comSubjectLabel")}</dt><dd>{t("comSubjectGrade", { subject: term.subject, grade: term.grade })}</dd>
          <dt>{t("comUsedLabel")}</dt><dd>{t("comUsage", { chapters: term.usage.chapters, times: term.usage.occurrences })}</dd>
          <dt>{t("comSharedLabel")}</dt><dd>{term.sharedBy}, {fullDate(term.sharedAt)}</dd>
          <dt>{t("comStatusLabel")}</dt><dd>{term.verified ? t("comVerifiedLong") : t("comNotVerified")}</dd>
        </dl>
        <div className="row">
          <button type="button" disabled={busy} onClick={onSave}><Icon name="bookmark" size={18} />{term.saved ? t("comUnsave") : t("comSave")}</button>
          {admin && <button type="button" disabled={busy} onClick={() => void run(() => put(`/v1/commons/terms/${term.id}/verified`, { verified: !term.verified }), term.verified ? t("comUnverifiedToast") : t("comVerifiedToast"))}><Icon name="check" size={18} />{term.verified ? t("comUnverify") : t("comVerify")}</button>}
          {(term.mine || admin) && (confirming
            ? <><span role="status">{t("comWithdrawConfirm")}</span><button type="button" className="danger" disabled={busy} onClick={() => void run(() => del(`/v1/commons/terms/${term.id}`), t("comWithdrawn"), true)}>{t("comWithdraw")}</button><button type="button" disabled={busy} onClick={() => setConfirming(false)}>{t("cancel")}</button></>
            : <button type="button" className="danger" disabled={busy} onClick={() => setConfirming(true)}>{t("comWithdraw")}</button>)}
        </div>
      </div>
    </Modal>
  );
}

function ChapterGlossaries({ chapters }: { chapters: CommonsChapter[] }) {
  const [search, setSearch] = useState("");
  const needle = search.trim().toLowerCase();
  const found = chapters.filter((c) => !needle || `${c.title} ${c.className}`.toLowerCase().includes(needle));
  const paged = usePaged(found, CHAPTERS_PER_PAGE, needle);
  const overview = useOverview().data;
  const coverOf = (c: CommonsChapter) => coverFrom(overview?.chapters.find((x) => x.classCode === c.classCode && x.chapterId === c.chapterId)?.cover)
    ?? subjectCover(overview?.classes.find((x) => x.classCode === c.classCode)?.subject ?? "");
  return (
    <section className="com-panel com-side" aria-labelledby="own-h">
      <div className="com-side-head">
        <h2 id="own-h">{t("comOwn")}</h2>
        {chapters.length > 0 && (
          <div className="search">
            <label htmlFor="chapter-search" className="sr-only">{t("comSearchChapters")}</label>
            <span className="search-icon" aria-hidden="true"><Icon name="search" size={18} /></span>
            <input id="chapter-search" type="search" placeholder={t("comSearchChapters")} value={search} onChange={(e) => setSearch(e.target.value)} />
          </div>
        )}
      </div>
      <p className="muted">{t("comOwnHelp")}</p>
      {chapters.length === 0 ? <Blank icon="glossary" title={t("comOwnNone")} actions={<Link className="btn" href="/">{t("navClasses")}</Link>} />
        : found.length === 0 ? <Blank icon="search" title={t("comNoChapterMatch")} /> : (
          <ScrollArea label={t("comOwn")} resetKey={paged.page}>
          <ul className="com-chapters">
            {paged.visible.map((c) => {
              const pct = c.terms ? Math.round((c.locked / c.terms) * 100) : 0;
              return (
                <li key={`${c.classCode}/${c.chapterId}`}>
                  <span className="a-cover" style={coverVars(coverOf(c))} aria-hidden="true"><Art name={coverOf(c).art} /></span>
                  <span className="com-ch">
                    <strong>{c.title}</strong>
                    <small>{c.className}</small>
                    <small className="counts">{t("comTermsLocked", { terms: c.terms, locked: c.locked })}</small>
                    <span className="com-bar" aria-hidden="true"><i style={{ width: `${pct}%` }} /></span>
                    <small className="counts">{pct}%</small>
                  </span>
                  <Link className="btn com-open" href={`/classes/${c.classCode}/chapters/${c.chapterId}?panel=review&tab=glossary`}>{t("open")}<span className="sr-only">: {c.title}</span><Icon name="arrow" size={17} /></Link>
                </li>
              );
            })}
          </ul>
          </ScrollArea>
        )}
      <Pagination label={t("comOwn")} page={paged.page} pageSize={CHAPTERS_PER_PAGE} total={found.length} onPage={paged.setPage} />
    </section>
  );
}

function CommonsView() {
  const toast = useToast();
  const [data, setData] = useState<Commons | null>(null);
  const [error, setError] = useState<unknown>(null);
  const [tab, setTab] = useUrlParam<Tab>("tab", TABS, "all");
  const [view, setView] = useState<View>("grid");
  const [search, setSearch] = useState("");
  const [subject, setSubject] = useState("");
  const [language, setLanguage] = useState("");
  const [grade, setGrade] = useState("");
  const [sort, setSort] = useState<Sort>("used");
  const [adding, setAdding] = useState<string | null>(null);
  const [details, setDetails] = useState<string | null>(null);
  const [sharing, setSharing] = useState(false);

  const load = useCallback(() => get<Commons>("/v1/commons").then(setData).catch(setError), []);
  useEffect(() => { void load(); }, [load]);

  const terms = data?.terms ?? [];
  const inTab = terms.filter((x) => (tab === "verified" ? x.verified : tab === "saved" ? x.saved : tab === "mine" ? x.mine : true));
  const needle = search.trim().toLocaleLowerCase();
  const found = inTab
    .filter((x) => (!subject || x.subject === subject) && (!language || x.language === language) && (!grade || String(x.grade) === grade))
    .filter((x) => !needle || [x.en, x.localized, x.definition, x.example, x.subject, languageName(x.language)].join(" ").toLocaleLowerCase().includes(needle))
    .sort((a, b) => (sort === "az" ? a.en.localeCompare(b.en) : sort === "new" ? b.sharedAt.localeCompare(a.sharedAt) : b.usage.chapters - a.usage.chapters || b.usage.occurrences - a.usage.occurrences || a.en.localeCompare(b.en)));
  const paged = usePaged(found, TERMS_PER_PAGE, [tab, needle, subject, language, grade, sort].join("|"));

  async function toggleSave(term: CommonsTerm) {
    try {
      await api(`/v1/commons/terms/${term.id}/save`, { method: term.saved ? "DELETE" : "PUT" });
      await load();
    } catch (e) {
      toast(messageOf(e), "error");
    }
  }

  const uniq = <T,>(xs: T[]) => [...new Set(xs)];
  const select = (label: string, value: string, set: (v: string) => void, all: string, options: [string, string][]) => (
    <select aria-label={label} value={value} onChange={(e) => set(e.target.value)}>
      <option value="">{all}</option>
      {options.map(([v, text]) => <option key={v} value={v}>{text}</option>)}
    </select>
  );
  const emptyTitle: Record<Tab, string> = { all: t("comEmptyAll"), verified: t("comEmptyVerified"), saved: t("comEmptySaved"), mine: t("comEmptyMine") };
  const addTerm = terms.find((x) => x.id === adding);
  const detailTerm = terms.find((x) => x.id === details);
  const views: [View, IconName, string][] = [["grid", "grid", t("comViewGrid")], ["list", "list", t("comViewList")], ["compact", "rows", t("comViewCompact")]];

  return (
    <div className="page commons-page">
      <Breadcrumb items={[{ label: t("navCommons") }]} />
      <header className="a-head">
        <div>
          <h1>{t("navCommons")}</h1>
          <p>{t("comSubtitle")}</p>
        </div>
      </header>
      <ErrorAlert error={error} />
      {!data ? (!error && <Loading />) : (
        <>
          <Stats data={data} />
          <div className="com-cols">
            <section className="com-panel com-main" aria-labelledby="terms-h">
              <div className="com-top">
                <h2 id="terms-h">{t("comTermsTitle")}</h2>
                <div className="com-views" role="group" aria-label={t("comViews")}>
                  {views.map(([id, icon, label]) => (
                    <button key={id} type="button" aria-pressed={view === id} aria-label={label} title={label} onClick={() => setView(id)}><Icon name={icon} size={19} /></button>
                  ))}
                </div>
              </div>
              <Tabs label={t("comTermsTitle")} idBase="com" value={tab} onChange={setTab} tabs={[
                { id: "all", label: t("comTabAll") }, { id: "verified", label: t("comTabVerified") },
                { id: "saved", label: t("comTabSaved") }, { id: "mine", label: t("comTabMine") },
              ]} />
              <div role="tabpanel" id="com-panel" aria-labelledby={`com-tab-${tab}`}>
                <div className="com-filters">
                  <div className="search">
                    <label htmlFor="term-search" className="sr-only">{t("comSearch")}</label>
                    <span className="search-icon" aria-hidden="true"><Icon name="search" size={18} /></span>
                    <input id="term-search" type="search" placeholder={t("comSearch")} value={search} onChange={(e) => setSearch(e.target.value)} />
                  </div>
                  {select(t("comSubjectLabel"), subject, setSubject, t("comAllSubjects"), uniq(terms.map((x) => x.subject)).sort().map((s) => [s, s]))}
                  {select(t("comLanguageLabel"), language, setLanguage, t("comAllLanguages"), uniq(terms.map((x) => x.language)).map((c) => [c, languageName(c)]))}
                  {select(t("comGradeLabel"), grade, setGrade, t("comAllGrades"), uniq(terms.map((x) => x.grade)).sort((a, b) => a - b).map((g) => [String(g), t("comGrade", { grade: g })]))}
                  <select aria-label={t("comSortLabel")} value={sort} onChange={(e) => setSort(e.target.value as Sort)}>
                    <option value="used">{t("comSortUsed")}</option>
                    <option value="new">{t("comSortNew")}</option>
                    <option value="az">{t("comSortAz")}</option>
                  </select>
                </div>
                {found.length === 0 ? (
                  inTab.length === 0
                    ? <Blank icon={tab === "saved" ? "bookmark" : "glossary"} title={emptyTitle[tab]}>{tab === "all" && <p>{t("comEmptyAllHelp")}</p>}</Blank>
                    : <Blank icon="search" title={t("comNoMatch")} />
                ) : (
                  <ScrollArea label={t("comTermsTitle")} max={640} resetKey={paged.page}>
                  <ul className={`com-terms ${view}-view`}>
                    {paged.visible.map((x) => (
                      <TermCard key={x.id} term={x} onSave={() => void toggleSave(x)} onAdd={() => setAdding(x.id)} onDetails={() => setDetails(x.id)} />
                    ))}
                  </ul>
                  </ScrollArea>
                )}
                <Pagination label={t("comTermsTitle")} page={paged.page} pageSize={TERMS_PER_PAGE} total={found.length} onPage={paged.setPage} />
              </div>
              <div className="com-share">
                <button type="button" className="primary" disabled={!data.shareable.length} onClick={() => setSharing(true)}><Icon name="upload" size={19} />{t("comShare")}</button>
                <div>
                  <p>{t("comShareLine")}</p>
                  <p>{data.shareable.length ? t("comSharePending", { n: data.shareable.length }) : t("comShareNone")}</p>
                </div>
              </div>
            </section>
            <ChapterGlossaries chapters={data.chapters} />
          </div>
          {addTerm && <AddModal term={addTerm} chapters={data.chapters} onClose={() => setAdding(null)} onAdded={() => void load()} />}
          {detailTerm && <DetailsModal term={detailTerm} onClose={() => setDetails(null)} onChanged={() => void load()} onSave={() => void toggleSave(detailTerm)} />}
          {sharing && <ShareModal items={data.shareable} onClose={() => setSharing(false)} onShared={() => void load()} />}
        </>
      )}
    </div>
  );
}

export default function CommonsPage() {
  // The tab lives in the URL (useSearchParams), which needs a Suspense boundary.
  return <Suspense fallback={<div className="page"><Loading /></div>}><ToastProvider><CommonsView /></ToastProvider></Suspense>;
}
