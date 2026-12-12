"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useCallback, useEffect, useState, type CSSProperties } from "react";
import { t } from "@/i18n";
import { ErrorAlert, Field, Loading } from "@/components/common";
import { Modal, Pagination } from "@/components/ui";
import { get, messageOf, post } from "@/lib/web/api";
import { LANGUAGES, languageName } from "@/lib/languages";
import type { ClassView } from "@/lib/types";
import { useMe } from "@/lib/web/me";
import { setQuery } from "@/lib/web/urlState";

const PAGE_SIZES = [12, 24, 48] as const;
const SORTS = ["new", "name", "grade"] as const;
type Sort = (typeof SORTS)[number];

export default function ClassesPage() {
  // Search, filters and the page live in the URL (useSearchParams), which needs a Suspense boundary.
  return <Suspense fallback={<div className="page"><Loading /></div>}><Classes /></Suspense>;
}

function Classes() {
  const me = useMe();
  const params = useSearchParams();
  const [list, setList] = useState<ClassView[] | null>(null);
  const [error, setError] = useState<unknown>(null);
  const [creating, setCreating] = useState(false);

  const load = useCallback(() => get<ClassView[]>("/v1/classes").then((l) => { setList(l); setError(null); }).catch(setError), []);
  useEffect(() => { void load(); }, [load]);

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
  const students = (list ?? []).reduce((n, c) => n + (c.counts?.students ?? 0), 0);
  const canCreate = !!me && me.role !== "reviewer" && me.role !== "student";

  const newButton = <button type="button" className="primary" onClick={() => setCreating(true)}><span aria-hidden="true">＋</span> {t("newClass")}</button>;

  return (
    <div className="page">
      <header className="page-head">
        <div>
          <h1>{t("classesTitle")}</h1>
          <p className="muted">{list ? t("classesSummary", { classes: list.length, students }) : ""}</p>
        </div>
        {canCreate && newButton}
      </header>
      <ErrorAlert error={error} />

      {list === null ? (error ? <button type="button" onClick={() => void load()}>{t("tryAgain")}</button> : <Loading />) : list.length === 0 ? (
        <section className="card empty-state">
          <h2>{t("classesEmptyTitle")}</h2>
          <p className="muted">{t("classesEmpty")}</p>
          {canCreate && newButton}
        </section>
      ) : (
        <>
          <div className="list-toolbar" role="search">
            <div className="search">
              <label htmlFor="cq" className="sr-only">{t("findClass")}</label>
              <svg className="search-icon" width="18" height="18" viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="7" fill="none" stroke="currentColor" strokeWidth="2" /><path d="M20 20l-3.5-3.5" stroke="currentColor" strokeWidth="2" strokeLinecap="round" /></svg>
              <input id="cq" type="search" placeholder={t("findClassPlaceholder")} value={q} onChange={(e) => set({ q: e.target.value || null })} />
            </div>
            <div className="filters">
              <label className="sr-only" htmlFor="cf-lang">{t("language")}</label>
              <select id="cf-lang" value={lang} onChange={(e) => set({ lang: e.target.value || null })}>
                <option value="">{t("allLanguages")}</option>
                {languages.map((code) => <option key={code} value={code}>{languageName(code)}</option>)}
              </select>
              <label className="sr-only" htmlFor="cf-grade">{t("grade")}</label>
              <select id="cf-grade" value={grade} onChange={(e) => set({ grade: e.target.value || null })}>
                <option value="">{t("allGrades")}</option>
                {grades.map((g) => <option key={g} value={g}>{t("gradeN", { n: g })}</option>)}
              </select>
              <label className="sr-only" htmlFor="cf-sort">{t("sortBy")}</label>
              <select id="cf-sort" value={sort} onChange={(e) => set({ sort: e.target.value === "new" ? null : e.target.value })}>
                {SORTS.map((s) => <option key={s} value={s}>{t(`classSort_${s}`)}</option>)}
              </select>
              {filtersOn && <button type="button" className="small ghost" onClick={clear}>{t("clearFilters")}</button>}
            </div>
            <p className="result-count" role="status">{t("classResultCount", { n: filtered.length, total: list.length })}</p>
          </div>

          {filtered.length === 0 ? (
            <section className="card empty-state">
              <h2>{t("noMatchesTitle")}</h2>
              <p className="muted">{t("noClassMatchesHelp")}</p>
              <button type="button" onClick={clear}>{t("clearFilters")}</button>
            </section>
          ) : (
            <ul className="class-grid">
              {visible.map((c) => <ClassCard key={c.classCode} c={c} />)}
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

function ClassCard({ c }: { c: ClassView }) {
  const id = `class-${c.classCode}`;
  return (
    <li className="card dash-card">
      <div className="dash-head">
        <span className="dash-badge" aria-hidden="true" style={{ "--av": `var(--accent-${(c.grade % 6) + 1})` } as CSSProperties}>{c.grade}</span>
        <div>
          <h2><Link href={`/classes/${c.classCode}`} className="stretched" aria-describedby={id}>{c.name}</Link></h2>
          <p className="muted">{c.subject} · {t("gradeN", { n: c.grade })}</p>
        </div>
      </div>
      <p className="row fine" id={id}>
        <span className="chip">{languageName(c.language)}</span>
        <span className="chip mono"><span className="sr-only">{t("classCode")} </span>{c.classCode}</span>
      </p>
      {c.counts && (
        <dl className="dash-stats">
          <div><dt>{t("studentsTitle")}</dt><dd>{c.counts.students}</dd></div>
          <div><dt>{t("staffShort")}</dt><dd>{c.counts.staff}</dd></div>
          <div><dt>{t("publishedChapters")}</dt><dd>{c.counts.published}<span className="muted">/{c.counts.chapters}</span></dd></div>
        </dl>
      )}
    </li>
  );
}

function NewClassDialog({ onClose }: { onClose: () => void }) {
  const router = useRouter();
  const [form, setForm] = useState({ name: "", subject: "", grade: "10", language: "hi" });
  const [error, setError] = useState<unknown>(null);
  const [busy, setBusy] = useState(false);

  async function create(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const made = await post<ClassView>("/v1/classes", { name: form.name, subject: form.subject, grade: Number(form.grade), language: form.language });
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
          <button type="submit" form="new-class" className="primary" disabled={busy || !form.name.trim() || !form.subject.trim()}>{busy ? t("working") : t("create")}</button>
        </>
      }>
      <form id="new-class" className="stack" onSubmit={(e) => void create(e)}>
        {error ? <p className="notice bad" role="alert">{messageOf(error)}</p> : null}
        <Field id="cn" label={t("className")}><input id="cn" required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} /></Field>
        <Field id="cs" label={t("subject")}><input id="cs" required value={form.subject} onChange={(e) => setForm({ ...form, subject: e.target.value })} /></Field>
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
      </form>
    </Modal>
  );
}
