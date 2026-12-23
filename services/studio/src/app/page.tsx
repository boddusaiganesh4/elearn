"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useCallback, useEffect, useRef, useState } from "react";
import { t } from "@/i18n";
import { ErrorAlert, Field, Loading } from "@/components/common";
import { Breadcrumb, Modal, Pagination, ToastProvider } from "@/components/ui";
import { ClassCard } from "@/components/ClassCard";
import { Icon } from "@/components/icons";
import { StatCards } from "@/components/StatCards";
import { useModKey } from "@/components/TopbarTools";
import { useOverview } from "@/lib/web/overview";
import { get, messageOf, post } from "@/lib/web/api";
import { LANGUAGES, languageName } from "@/lib/languages";
import { PendingNotice } from "@/components/PendingLesson";
import type { ClassView } from "@/lib/types";
import { useMe } from "@/lib/web/me";
import { setQuery } from "@/lib/web/urlState";

const PAGE_SIZES = [12, 24, 48] as const;
const SORTS = ["new", "name", "grade"] as const;
type Sort = (typeof SORTS)[number];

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
  const sort: Sort = SORTS.find((s) => s === params.get("sort")) ?? "new";
  const pageSize = PAGE_SIZES.find((n) => String(n) === params.get("size")) ?? PAGE_SIZES[0];
  const filtersOn = !!(q || lang || grade);
  const set = (values: Record<string, string | null>) => setQuery({ ...values, page: null });
  const clear = () => set({ q: null, lang: null, grade: null });

  const needle = q.trim().toLowerCase();
  const filtered = (list ?? []).filter((c) =>
    (!needle || `${c.name} ${c.subject} ${c.classCode} ${c.teacherName ?? ""}`.toLowerCase().includes(needle))
    && (!lang || c.language === lang) && (!grade || String(c.grade) === grade));
  // The server sends newest first.
  if (sort === "name") filtered.sort((a, b) => a.name.localeCompare(b.name));
  if (sort === "grade") filtered.sort((a, b) => a.grade - b.grade || a.name.localeCompare(b.name));

  const pages = Math.max(1, Math.ceil(filtered.length / pageSize));
  const page = Math.min(Math.max(1, Number(params.get("page")) || 1), pages);
  const visible = filtered.slice((page - 1) * pageSize, page * pageSize);
  const languages = [...new Set((list ?? []).map((c) => c.language))].sort((a, b) => languageName(a).localeCompare(languageName(b)));
  const grades = [...new Set((list ?? []).map((c) => c.grade))].sort((a, b) => a - b);
  const published = (list ?? []).reduce((n, c) => n + (c.counts?.published ?? 0), 0);
  const chapters = (list ?? []).reduce((n, c) => n + (c.counts?.chapters ?? 0), 0);
  const places = (list ?? []).reduce((n, c) => n + (c.counts?.students ?? 0), 0);
  const canCreate = !!me && me.role !== "reviewer" && me.role !== "student" && me.approved !== false;
  const view = params.get("view") === "list" ? "list" : "grid";

  const newButton = <button type="button" className="primary create" onClick={() => setCreating(true)}><Icon name="plus" size={18} />{t("newClass")}</button>;

  return (
    <div className="page">
      <Breadcrumb items={[{ label: t("navClasses") }]} />
      <header className="page-head hero">
        <div>
          <h1>{t("classesTitle")}</h1>
          <p className="muted">{list ? t("classesSummary", { classes: list.length, students: places }) : ""}</p>
        </div>
        <div className="hero-side">
          {list && list.length > 0 && (
            <StatCards label={t("summary")} stats={[
              { icon: "classes", value: list.length, label: t("statClasses") },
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
                <select id="cf-sort" value={sort} onChange={(e) => set({ sort: e.target.value === "new" ? null : e.target.value })}>
                  {SORTS.map((s) => <option key={s} value={s}>{t(`classSort_${s}`)}</option>)}
                </select>
                <Icon name="chevron" size={16} />
              </span>
              {filtersOn && <button type="button" className="small ghost" onClick={clear}>{t("clearFilters")}</button>}
            </div>
            <p className="result-count" role="status">{t("classResultCount", { n: filtered.length, total: list.length })}</p>
            <div className="view-toggle" role="group" aria-label={t("viewAs")}>
              <button type="button" aria-pressed={view === "grid"} aria-label={t("viewGrid")} title={t("viewGrid")} onClick={() => setQuery({ view: null })}><Icon name="grid" /></button>
              <button type="button" aria-pressed={view === "list"} aria-label={t("viewList")} title={t("viewList")} onClick={() => setQuery({ view: "list" })}><Icon name="list" /></button>
            </div>
          </div>

          {filtered.length === 0 ? (
            <section className="card empty-state">
              <h2>{t("noMatchesTitle")}</h2>
              <p className="muted">{t("noClassMatchesHelp")}</p>
              <button type="button" onClick={clear}>{t("clearFilters")}</button>
            </section>
          ) : (
            <ul className={`class-grid ${view === "list" ? "as-list" : ""}`}>
              {visible.map((c) => <ClassCard key={c.classCode} c={c} />)}
              {canCreate && page === pages && (
                <li className="add-tile">
                  <button type="button" onClick={() => setCreating(true)}>
                    <strong><Icon name="plus" />{t("addClassTile")}</strong>
                    <span>{t("addClassTileHelp")}</span>
                  </button>
                </li>
              )}
            </ul>
          )}
          <Pagination label={t("pagination")} page={page} pageSize={pageSize} total={filtered.length} sizes={PAGE_SIZES}
            onPage={(p) => setQuery({ page: p <= 1 ? null : String(p) })}
            onPageSize={(n) => set({ size: n === PAGE_SIZES[0] ? null : String(n) })} />
        </>
      )}

      {creating && <NewClassDialog onClose={() => setCreating(false)} />}
    </div>
  );
}

function NewClassDialog({ onClose }: { onClose: () => void }) {
  const router = useRouter();
  const [form, setForm] = useState({ name: "", subject: "", grade: "10", language: "hi", section: "", book: "", chapters: "" });
  const [error, setError] = useState<unknown>(null);
  const [busy, setBusy] = useState(false);

  async function create(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const made = await post<ClassView>("/v1/classes", {
        name: form.name, subject: form.subject, grade: Number(form.grade), language: form.language,
        ...(form.section.trim() ? { section: form.section.trim() } : {}),
        ...(form.book.trim() ? { textbook: { title: form.book, chapters: form.chapters.split("\n") } } : {}),
      });
      router.push(`/classes/${made.classCode}`);
    } catch (err) {
      setError(err);
      setBusy(false);
    }
  }

  return (
    <Modal open size="md" busy={busy} onClose={onClose} title={t("newClass")} description={t("newClassHelp")}
      footer={
        <>
          <button type="button" onClick={onClose} disabled={busy}>{t("cancel")}</button>
          <button type="submit" form="new-class" className="primary" disabled={busy || !form.name.trim() || !form.subject.trim() || (!!form.book.trim() && !form.chapters.trim())}>{busy ? t("working") : t("create")}</button>
        </>
      }>
      <form id="new-class" className="stack" onSubmit={(e) => void create(e)}>
        {error ? <p className="notice bad" role="alert">{messageOf(error)}</p> : null}
        <Field id="cn" label={t("className")}><input id="cn" required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} /></Field>
        <Field id="cs" label={t("subject")}><input id="cs" required value={form.subject} onChange={(e) => setForm({ ...form, subject: e.target.value })} /></Field>
        <Field id="csec" label={t("section")} hint={t("sectionHelp")}><input id="csec" maxLength={16} value={form.section} onChange={(e) => setForm({ ...form, section: e.target.value })} /></Field>
        <div className="grid-2">
          <Field id="cg" label={t("grade")}>
            <select id="cg" value={form.grade} onChange={(e) => setForm({ ...form, grade: e.target.value })}>
              {Array.from({ length: 12 }, (_, i) => i + 1).map((g) => <option key={g} value={g}>{g}</option>)}
            </select>
          </Field>
          <Field id="cl" label={t("language")}>
            <select id="cl" value={form.language} onChange={(e) => setForm({ ...form, language: e.target.value })}>
              {LANGUAGES.map(([code, name]) => <option key={code} value={code}>{name}</option>)}
            </select>
          </Field>
        </div>
        <Field id="cbook" label={t("textbookOptional")} hint={t("textbookHelp")}>
          <input id="cbook" maxLength={200} value={form.book} onChange={(e) => setForm({ ...form, book: e.target.value })} />
        </Field>
        {form.book.trim() && (
          <Field id="cbc" label={t("textbookChapters")} hint={t("textbookChaptersHelp")}>
            <textarea id="cbc" rows={6} value={form.chapters} onChange={(e) => setForm({ ...form, chapters: e.target.value })} />
          </Field>
        )}
      </form>
    </Modal>
  );
}
