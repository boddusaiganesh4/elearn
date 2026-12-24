"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Suspense, useCallback, useEffect, useRef, useState } from "react";
import { t } from "@/i18n";
import { ErrorAlert, Loading } from "@/components/common";
import { Breadcrumb, Pagination, ToastProvider } from "@/components/ui";
import { GroupCard } from "@/components/GroupCard";
import { Icon } from "@/components/icons";
import { NewClassDialog } from "@/components/NewClassDialog";
import { StatCards } from "@/components/StatCards";
import { useModKey } from "@/components/TopbarTools";
import { useOverview } from "@/lib/web/overview";
import { get } from "@/lib/web/api";
import { languageName } from "@/lib/languages";
import { PendingNotice } from "@/components/PendingLesson";
import type { ClassView } from "@/lib/types";
import { subjectIcon } from "@/lib/web/classTheme";
import { groupClasses, groupName, subjectTone } from "@/lib/web/groups";
import { useMe } from "@/lib/web/me";
import { setQuery } from "@/lib/web/urlState";
import "./classes/class.css";

const PAGE_SIZES = [6, 12, 24, 48] as const;
/** By grade (the default) the classes sit under grade headings; the other orders are one list. */
const SORTS = ["grade", "name", "new"] as const;
type Sort = (typeof SORTS)[number];
/** How many of a teacher's own subjects are offered as shortcuts. */
const SHORTCUTS = 6;

export default function ClassesPage() {
  // Search, filters and the page live in the URL (useSearchParams), which needs a Suspense boundary.
  return <Suspense fallback={<div className="page"><Loading /></div>}><ToastProvider><Classes /></ToastProvider></Suspense>;
}

function Classes() {
  const me = useMe();
  const params = useSearchParams();
  const [list, setList] = useState<ClassView[] | null>(null);
  const [error, setError] = useState<unknown>(null);
  const [creating, setCreating] = useState(false);

  const load = useCallback(() => get<ClassView[]>("/v1/classes").then((l) => { setList(l); setError(null); }).catch(setError), []);
  useEffect(() => { void load(); }, [load]);
  const overview = useOverview().data;
  const mod = useModKey();
  const search = useRef<HTMLInputElement>(null);
  // Ctrl+F finds a class. Pressed again while in the box, the browser's own find opens as usual.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "f" && search.current && document.activeElement !== search.current) {
        e.preventDefault();
        search.current.focus();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const q = params.get("q") ?? "";
  const lang = params.get("lang") ?? "";
  const grade = params.get("grade") ?? "";
  const filtersOn = !!(q || lang || grade);
  const sort: Sort = SORTS.find((s) => s === params.get("sort")) ?? "grade";
  const pageSize = PAGE_SIZES.find((n) => String(n) === params.get("size")) ?? PAGE_SIZES[0];
  // A new search, filter or order starts again at the first page.
  const set = (values: Record<string, string | null>) => setQuery({ ...values, page: null });
  const clear = () => set({ q: null, lang: null, grade: null });
  const view = params.get("view") === "list" ? "list" : "grid";

  const all = list ?? [];
  const groups = groupClasses(all);
  const needle = q.trim().toLowerCase();
  const shown = groups.filter((g) =>
    (!needle || `${groupName(g)} ${g.subjects.map((c) => `${c.name} ${c.subject} ${c.classCode} ${c.teacherName ?? ""}`).join(" ")}`.toLowerCase().includes(needle))
    && (!lang || g.subjects.some((c) => c.language === lang)) && (!grade || String(g.grade) === grade));
  const newest = (g: (typeof groups)[number]) => g.subjects.reduce((at, c) => (c.createdAt > at ? c.createdAt : at), "");
  // groupClasses already has them in grade order.
  if (sort === "name") shown.sort((a, b) => groupName(a).localeCompare(groupName(b), undefined, { numeric: true }));
  if (sort === "new") shown.sort((a, b) => newest(b).localeCompare(newest(a)));
  const pages = Math.max(1, Math.ceil(shown.length / pageSize));
  const page = Math.min(Math.max(1, Number(params.get("page")) || 1), pages);
  const visible = shown.slice((page - 1) * pageSize, page * pageSize);
  /** What the page is cut into: a part for each grade, or everything in one. */
  const parts = sort === "grade" ? [...new Set(visible.map((g) => g.grade))].map((n) => ({ n: n as number | null, list: visible.filter((g) => g.grade === n) }))
    : [{ n: null, list: visible }];
  const languages = [...new Set(all.map((c) => c.language))].sort((a, b) => languageName(a).localeCompare(languageName(b)));
  const grades = [...new Set(groups.map((g) => g.grade))];
  const published = all.reduce((n, c) => n + (c.counts?.published ?? 0), 0);
  const chapters = all.reduce((n, c) => n + (c.counts?.chapters ?? 0), 0);
  const waiting = new Map((overview?.waitingQuestions ?? []).map((w) => [w.classCode, w.count]));
  const canCreate = !!me && me.role !== "reviewer" && me.role !== "student" && me.approved !== false;

  // The subjects the person teaches, the one worked on most recently first (the overview lists chapters newest first).
  const recent = [...new Set((overview?.chapters ?? []).map((c) => c.classCode))];
  const rank = (code: string) => (recent.includes(code) ? recent.indexOf(code) : recent.length);
  const mine = all.filter((c) => me?.classes.some((m) => m.classCode === c.classCode && m.role === "teacher"))
    .sort((a, b) => rank(a.classCode) - rank(b.classCode) || a.name.localeCompare(b.name)).slice(0, SHORTCUTS);
  const groupOf = (code: string) => groups.find((g) => g.subjects.some((c) => c.classCode === code));

  const newButton = <button type="button" className="primary create" onClick={() => setCreating(true)}><Icon name="plus" size={18} />{t("newClass")}</button>;

  return (
    <div className="page">
      <Breadcrumb items={[{ label: t("navClasses") }]} />
      <header className="page-head hero">
        <div>
          <h1>{t("classesTitle")}</h1>
          <p className="muted">{list && list.length > 0 ? t("classesGroupedSummary") : ""}</p>
        </div>
        <div className="hero-side">
          {list && list.length > 0 && (
            <StatCards label={t("summary")} stats={[
              { icon: "classes", value: groups.length, label: t("statClasses") },
              { icon: "people", value: overview?.students ?? "–", label: t("studentsTitle") },
              { icon: "people", value: overview?.collaborators ?? "–", label: t("statCollaborators") },
              { ring: chapters ? published / chapters : 0, value: `${published} / ${chapters}`, label: t("statUnits") },
            ]} />
          )}
          {canCreate && newButton}
        </div>
      </header>
      <PendingNotice text="pendingAfterSignIn" />
      <ErrorAlert error={error} />

      {list === null ? (error ? <button type="button" onClick={() => void load()}>{t("tryAgain")}</button> : <Loading />) : list.length === 0 ? (
        <section className="card empty-state">
          <h2>{t("classesEmptyTitle")}</h2>
          <p className="muted">{t("classesEmpty")}</p>
          {canCreate && newButton}
        </section>
      ) : (
        <>
          {mine.length > 1 && (
            <section className="card my-subjects" aria-labelledby="mine-h">
              <h2 id="mine-h">{t("yourSubjects")}</h2>
              <p className="muted">{t("yourSubjectsHelp")}</p>
              <ul>
                {mine.map((c) => {
                  const g = groupOf(c.classCode);
                  const n = waiting.get(c.classCode) ?? 0;
                  return (
                    <li key={c.classCode}>
                      <Link className={`tone-${subjectTone(c.subject)}`} href={`/classes/${c.classCode}`}>
                        <span className="subject-icon" aria-hidden="true"><Icon name={subjectIcon(c.subject)} size={20} /></span>
                        <span><strong>{c.subject}</strong><small>{g ? groupName(g) : c.name}</small></span>
                        {n > 0 && <span className="badge-count">{n}<span className="sr-only"> {t("yourSubjectsWaiting")}</span></span>}
                      </Link>
                    </li>
                  );
                })}
              </ul>
            </section>
          )}

          <div className="list-toolbar classes-toolbar" role="search">
            <div className="search">
              <label htmlFor="cq" className="sr-only">{t("findClass")}</label>
              <Icon name="search" size={18} className="search-icon" />
              <input ref={search} id="cq" type="search" aria-keyshortcuts="Control+F Meta+F" placeholder={t("findClassPlaceholder")} value={q} onChange={(e) => set({ q: e.target.value || null })} />
              <kbd aria-hidden="true">{mod}F</kbd>
            </div>
            <div className="filters">
              <span className="pick"><Icon name="globe" size={18} />
                <label className="sr-only" htmlFor="cf-lang">{t("language")}</label>
                <select id="cf-lang" value={lang} onChange={(e) => set({ lang: e.target.value || null })}>
                  <option value="">{t("allLanguages")}</option>
                  {languages.map((code) => <option key={code} value={code}>{languageName(code)}</option>)}
                </select>
                <Icon name="chevron" size={16} />
              </span>
              <span className="pick"><Icon name="cap" size={18} />
                <label className="sr-only" htmlFor="cf-grade">{t("grade")}</label>
                <select id="cf-grade" value={grade} onChange={(e) => set({ grade: e.target.value || null })}>
                  <option value="">{t("allGrades")}</option>
                  {grades.map((g) => <option key={g} value={g}>{t("gradeN", { n: g })}</option>)}
                </select>
                <Icon name="chevron" size={16} />
              </span>
              <span className="pick"><Icon name="sort" size={18} />
                <label className="sr-only" htmlFor="cf-sort">{t("sortBy")}</label>
                <select id="cf-sort" value={sort} onChange={(e) => set({ sort: e.target.value === "grade" ? null : e.target.value })}>
                  {SORTS.map((s) => <option key={s} value={s}>{t(`classSort_${s}`)}</option>)}
                </select>
                <Icon name="chevron" size={16} />
              </span>
              {filtersOn && <button type="button" className="small ghost" onClick={clear}>{t("clearFilters")}</button>}
            </div>
            <p className="result-count" role="status">{t("classResultCount", { n: shown.length, total: groups.length })}</p>
            <div className="view-toggle" role="group" aria-label={t("viewAs")}>
              <button type="button" aria-pressed={view === "grid"} aria-label={t("viewGrid")} title={t("viewGrid")} onClick={() => setQuery({ view: null })}><Icon name="grid" /></button>
              <button type="button" aria-pressed={view === "list"} aria-label={t("viewList")} title={t("viewList")} onClick={() => setQuery({ view: "list" })}><Icon name="list" /></button>
            </div>
          </div>

          {shown.length === 0 ? (
            <section className="card empty-state">
              <h2>{t("noMatchesTitle")}</h2>
              <p className="muted">{t("noClassMatchesHelp")}</p>
              <button type="button" onClick={clear}>{t("clearFilters")}</button>
            </section>
          ) : parts.map((part, i) => (
            <section key={part.n ?? "all"} aria-labelledby={part.n === null ? undefined : `grade-${part.n}`} aria-label={part.n === null ? t("navClasses") : undefined}>
              {part.n !== null && <h2 id={`grade-${part.n}`} className="grade-head">{t("gradeN", { n: part.n })}</h2>}
              <ul className={`class-grid ${view === "list" ? "as-list" : ""}`}>
                {part.list.map((g) => <GroupCard key={g.key} g={g} waiting={waiting} />)}
                {canCreate && i === parts.length - 1 && page === pages && (
                  <li className="add-tile">
                    <button type="button" onClick={() => setCreating(true)}>
                      <strong><Icon name="plus" />{t("addClassTile")}</strong>
                      <span>{t("addClassTileHelp")}</span>
                    </button>
                  </li>
                )}
              </ul>
            </section>
          ))}
          <Pagination label={t("pagination")} page={page} pageSize={pageSize} total={shown.length} sizes={PAGE_SIZES}
            onPage={(p) => setQuery({ page: p <= 1 ? null : String(p) })}
            onPageSize={(n) => set({ size: n === PAGE_SIZES[0] ? null : String(n) })} />
        </>
      )}

      {creating && <NewClassDialog groups={groups} onClose={() => setCreating(false)} onMade={() => void load()} />}
    </div>
  );
}
