"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Suspense, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { t, type Key } from "@/i18n";
import { ErrorAlert, Field } from "@/components/common";
import { DownloadButton } from "@/components/people";
import { Icon } from "@/components/icons";
import { Avatar, Breadcrumb, MenuButton, Modal, Pagination, Tabs, ToastProvider, fullDate, relativeTime, useToast } from "@/components/ui";
import { ApiProblem, api, del, get, messageOf, patch, post } from "@/lib/web/api";
import { useMe, type ClassRole, type Role } from "@/lib/web/me";
import { setQuery } from "@/lib/web/urlState";
import type { ClassView } from "@/lib/types";

// ---------------------------------------------------------------- types and constants

type Person = {
  id: string; name: string; email: string; role: Role; disabled: boolean; mustChangePassword: boolean; createdAt: string;
  lastSignInAt?: string; classes: { classCode: string; role: ClassRole }[];
  approved: boolean; emailVerified: boolean; school?: string;
};
type Status = "active" | "pending" | "waiting" | "disabled";
type Sort = "name" | "role" | "last" | "created";

const ROLES: Role[] = ["admin", "teacher", "reviewer", "student"];
/** One tab per kind of account: everyone, the adults who run classes, and the learners. */
const TABS = ["all", "staff", "students"] as const;
type Tab = (typeof TABS)[number];
const TAB_ROLES: Record<Tab, readonly Role[]> = { all: ROLES, staff: ["admin", "teacher", "reviewer"], students: ["student"] };
const STATUS_FILTERS = ["all", "active", "waiting", "pending", "disabled"] as const;
const SORTS: Sort[] = ["name", "role", "last", "created"];
const PAGE_SIZES = [10, 25, 50, 100] as const;
const LEARNER_ORIGIN = process.env.NEXT_PUBLIC_LEARNER_ORIGIN ?? "http://localhost:5105";

const VERIFY_SHOWN = 4;
const statusOf = (p: Person): Status => (p.disabled ? "disabled" : !p.approved ? "waiting" : p.mustChangePassword ? "pending" : "active");
const classRoleFor = (role: Role): ClassRole | null => (role === "admin" ? null : role);
const signInUrl = (role: Role) => (role === "student" ? LEARNER_ORIGIN : `${window.location.origin}/login`);

function pick<T extends string>(raw: string | null, allowed: readonly T[], fallback: T): T {
  return raw !== null && (allowed as readonly string[]).includes(raw) ? (raw as T) : fallback;
}

/** Runs one request per item, a few at a time, reporting progress. Returns the failures with their messages. */
async function runAll<T>(items: T[], fn: (item: T) => Promise<void>, onProgress: (done: number) => void, parallel = 2) {
  const failed: { item: T; message: string }[] = [];
  let done = 0;
  let next = 0;
  const worker = async () => {
    while (next < items.length) {
      const item = items[next++];
      try { await fn(item); } catch (e) { failed.push({ item, message: messageOf(e) }); }
      onProgress(++done);
    }
  };
  await Promise.all(Array.from({ length: Math.min(parallel, items.length) }, worker));
  return failed;
}

function download(filename: string, text: string, type = "text/csv") {
  const url = URL.createObjectURL(new Blob([text], { type: `${type};charset=utf-8` }));
  const a = Object.assign(document.createElement("a"), { href: url, download: filename });
  document.body.append(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

const csvCell = (v: string) => `"${(/^[=+\-@]/.test(v) ? `'${v}` : v).replace(/"/g, '""')}"`;
const toCsv = (rows: string[][]) => rows.map((r) => r.map(csvCell).join(",")).join("\r\n") + "\r\n";

/** RFC 4180 CSV: quoted fields, doubled quotes, commas and line breaks inside quotes. */
function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let quoted = false;
  const src = text.replace(/^﻿/, "");
  for (let i = 0; i < src.length; i++) {
    const c = src[i];
    if (quoted) {
      if (c === '"' && src[i + 1] === '"') { cell += '"'; i++; }
      else if (c === '"') quoted = false;
      else cell += c;
    } else if (c === '"') quoted = true;
    else if (c === ",") { row.push(cell); cell = ""; }
    else if (c === "\n" || c === "\r") {
      if (c === "\r" && src[i + 1] === "\n") i++;
      row.push(cell);
      if (row.some((x) => x.trim())) rows.push(row);
      row = [];
      cell = "";
    } else cell += c;
  }
  row.push(cell);
  if (row.some((x) => x.trim())) rows.push(row);
  return rows.map((r) => r.map((x) => x.trim()));
}

// ---------------------------------------------------------------- page

export default function AdminPage() {
  return (
    <Suspense fallback={<div className="page"><TableSkeleton /></div>}>
      <ToastProvider>
        <Accounts />
      </ToastProvider>
    </Suspense>
  );
}

type Dialog =
  | { kind: "add" }
  | { kind: "import" }
  | { kind: "edit"; person: Person }
  | { kind: "delete"; person: Person }
  | { kind: "credentials"; people: { name: string; email: string; role: Role; password: string; invited?: boolean }[]; title: string }
  | { kind: "confirm"; action: BulkAction; people: Person[] };
type BulkAction = "disable" | "enable" | "email" | "temporary";

function Accounts() {
  const me = useMe();
  const toast = useToast();
  const params = useSearchParams();
  const [people, setPeople] = useState<Person[] | null>(null);
  const [classes, setClasses] = useState<ClassView[]>([]);
  const [emailEnabled, setEmailEnabled] = useState(true);
  const [loadError, setLoadError] = useState<unknown>(null);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [dialog, setDialog] = useState<Dialog | null>(null);
  const [search, setSearch] = useState(params.get("q") ?? "");
  const searchRef = useRef<HTMLInputElement>(null);

  const tab = pick(params.get("tab"), TABS, "all");
  const role = pick(params.get("role"), ["all", ...TAB_ROLES[tab]] as const, "all");
  const classCode = params.get("class") ?? "";
  const status = pick(params.get("status"), STATUS_FILTERS, "all");
  const sort = pick(params.get("sort"), SORTS, "name");
  const dir = params.get("dir") === "desc" ? "desc" : "asc";
  const page = Math.max(1, Number(params.get("page")) || 1);
  const pageSize = Number(pick(params.get("size"), PAGE_SIZES.map(String), "25"));

  const load = useCallback(async () => {
    try {
      const [p, c, cfg] = await Promise.all([
        get<Person[]>("/v1/users"),
        get<ClassView[]>("/v1/classes").catch(() => []),
        get<{ emailEnabled: boolean }>("/v1/auth/config").catch(() => ({ emailEnabled: true })),
      ]);
      setPeople(p);
      setClasses(c);
      setEmailEnabled(cfg.emailEnabled);
      setLoadError(null);
    } catch (e) { setLoadError(e); }
  }, []);
  // eslint-disable-next-line react-hooks/set-state-in-effect -- fetch on mount
  useEffect(() => { void load(); }, [load]);

  // Search is kept in the address bar (debounced) so a filtered view can be reloaded or shared.
  useEffect(() => {
    const timer = setTimeout(() => {
      // Only a new search goes back to page 1; a reload keeps the page in the address.
      const next = search.trim() || null;
      if (next !== new URL(window.location.href).searchParams.get("q")) setQuery({ q: next, page: null });
    }, 250);
    return () => clearTimeout(timer);
  }, [search]);

  // "/" focuses the search box, as in many admin consoles.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement).tagName;
      if (e.key === "/" && !["INPUT", "TEXTAREA", "SELECT"].includes(tag) && !document.querySelector("dialog[open]")) {
        e.preventDefault();
        searchRef.current?.focus();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const inTab = useMemo(() => (people ?? []).filter((p) => TAB_ROLES[tab].includes(p.role)), [people, tab]);
  const counts = {
    total: inTab.length,
    active: inTab.filter((p) => statusOf(p) === "active").length,
    waiting: inTab.filter((p) => statusOf(p) === "waiting").length,
    pending: inTab.filter((p) => statusOf(p) === "pending").length,
    disabled: inTab.filter((p) => p.disabled).length,
  };
  const tabCount = (x: Tab) => (people ? people.filter((p) => TAB_ROLES[x].includes(p.role)).length : undefined);

  const q = (params.get("q") ?? "").toLowerCase();
  const filtered = useMemo(() => {
    const rows = inTab.filter((p) =>
      (role === "all" || p.role === role) && (status === "all" || statusOf(p) === status)
      && (!classCode || p.classes.some((c) => c.classCode === classCode))
      && (!q || p.name.toLowerCase().includes(q) || p.email.includes(q) || p.classes.some((c) => c.classCode.toLowerCase() === q)));
    const key = (p: Person): string | number =>
      sort === "name" ? p.name.toLowerCase() : sort === "role" ? ROLES.indexOf(p.role) : sort === "last" ? (p.lastSignInAt ? Date.parse(p.lastSignInAt) : 0) : Date.parse(p.createdAt);
    return rows.sort((a, b) => {
      const x = key(a), y = key(b);
      const c = x < y ? -1 : x > y ? 1 : a.name.localeCompare(b.name);
      return dir === "asc" ? c : -c;
    });
  }, [inTab, role, status, classCode, q, sort, dir]);

  const pages = Math.max(1, Math.ceil(filtered.length / pageSize));
  const current = Math.min(page, pages);
  const visible = filtered.slice((current - 1) * pageSize, current * pageSize);
  const filtersOn = role !== "all" || status !== "all" || !!classCode || !!q;
  const selectedPeople = (people ?? []).filter((p) => selected.has(p.id));
  const selectable = (p: Person) => p.id !== me?.id;

  const setFilter = (values: Record<string, string | null>) => {
    setQuery({ ...values, page: null });
    setSelected(new Set());
  };
  const setTab = (x: Tab) => setFilter({ tab: x === "all" ? null : x, role: null, sort: null, dir: null });
  const sortBy = (s: Sort) => setQuery({ sort: s === "name" ? null : s, dir: sort === s && dir === "asc" ? "desc" : null });
  const clearFilters = () => {
    setSearch("");
    setFilter({ role: null, status: null, class: null, q: null });
  };

  const toggle = (id: string) => setSelected((s) => {
    const n = new Set(s);
    if (n.has(id)) n.delete(id); else n.add(id);
    return n;
  });
  const pageIds = visible.filter(selectable).map((p) => p.id);
  const allOnPage = pageIds.length > 0 && pageIds.every((id) => selected.has(id));
  const someOnPage = pageIds.some((id) => selected.has(id));
  const matchingIds = filtered.filter(selectable).map((p) => p.id);

  if (me && me.role !== "admin") {
    return (
      <div className="page page-narrow">
        <h1>{t("adminTitle")}</h1>
        <p className="notice" role="note">{t("adminOnly")}</p>
        <Link className="btn" href="/">{t("navClasses")}</Link>
      </div>
    );
  }

  const verify = async (p: Person) => {
    try {
      await patch(`/v1/users/${p.id}`, { approved: true });
      toast(t("verifiedPerson", { name: p.name }));
      await load();
    } catch (e) { toast(messageOf(e), "error"); }
  };

  const toVerify = (people ?? []).filter((p) => statusOf(p) === "waiting");

  const rowActions = (p: Person) => {
    const self = p.id === me?.id;
    return [
      ...(!p.approved && !p.disabled ? [{ label: t("verifyAccount"), onSelect: () => void verify(p) }] : []),
      { label: t("editDetails"), onSelect: () => setDialog({ kind: "edit", person: p }) },
      { label: t("setTempPassword"), onSelect: () => setDialog({ kind: "confirm", action: "temporary", people: [p] }), disabled: self },
      ...(emailEnabled ? [{ label: t("sendResetEmail"), onSelect: () => setDialog({ kind: "confirm", action: "email" as const, people: [p] }), disabled: p.disabled }] : []),
      p.disabled
        ? { label: t("enableAccount"), onSelect: () => setDialog({ kind: "confirm", action: "enable", people: [p] }), separatorBefore: true }
        : { label: t("disableAccount"), onSelect: () => setDialog({ kind: "confirm", action: "disable", people: [p] }), danger: true, disabled: self, separatorBefore: true },
      { label: t("deleteAccountMenu"), onSelect: () => setDialog({ kind: "delete", person: p }), danger: true, disabled: self },
    ];
  };

  const sortHeader = (s: Sort, label: string, className?: string) => (
    <th scope="col" className={className} aria-sort={sort === s ? (dir === "asc" ? "ascending" : "descending") : undefined}>
      <button type="button" className="th-sort" onClick={() => sortBy(s)}>
        {label}
        <span aria-hidden="true" className={`sort-ind ${sort === s ? "on" : ""}`}>{sort === s && dir === "desc" ? "↓" : "↑"}</span>
      </button>
    </th>
  );

  return (
    <div className="page admin">
      <Breadcrumb items={[{ label: t("navAdmin") }]} />
      <header className="a-head">
        <div>
          <h1>{t("navAdmin")}</h1>
          <p>{t("adminSubtitle")}</p>
        </div>
        <div className="a-actions">
          <DownloadButton path="/v1/audit?format=csv&limit=5000" filename="activity.csv" />
          <Link className="btn" href="/admin/messages">{t("messagesLink")}</Link>
          <button type="button" onClick={() => setDialog({ kind: "import" })}>{t("importCsv")}</button>
          <button type="button" className="primary" onClick={() => setDialog({ kind: "add" })}>
            <span aria-hidden="true">＋</span> {t(`addPerson_${tab}`)}
          </button>
        </div>
      </header>

      {loadError ? (
        <section className="card empty-state" role="alert">
          <h2>{t("loadFailedTitle")}</h2>
          <p>{messageOf(loadError)}</p>
          <button type="button" className="primary" onClick={() => void load()}>{t("tryAgain")}</button>
        </section>
      ) : (
        <>
          {toVerify.length > 0 && (
            <ul className="a-verify" aria-label={t("stat_waiting")}>
              {toVerify.slice(0, VERIFY_SHOWN).map((p) => (
                <li key={p.id} className="a-card a-in">
                  <Avatar name={p.name} />
                  <div><b>{p.name}</b><small>{p.email}</small></div>
                  <span className="chip">{t(`role_${p.role}`)}</span>
                  <small>{t("signedUp", { when: relativeTime(p.createdAt) })}</small>
                  <button type="button" className="primary" onClick={() => void verify(p)}><Icon name="tick" size={16} />{t("verifyAccount")}<span className="sr-only">: {p.name}</span></button>
                </li>
              ))}
              {toVerify.length > VERIFY_SHOWN && <li><button type="button" onClick={() => setFilter({ tab: null, role: null, status: "waiting" })}>{t("showMore")} ({toVerify.length - VERIFY_SHOWN})</button></li>}
            </ul>
          )}
          <Tabs label={t("accountKinds")} idBase="people" value={tab} onChange={setTab}
            tabs={TABS.map((x) => ({ id: x, label: t(`tab_${x}`), count: tabCount(x) }))} />

          <div role="tabpanel" id="people-panel" aria-labelledby={`people-tab-${tab}`}>
          <ul className="stat-row" aria-label={t("summary")}>
            {(["total", "active", "waiting", "pending", "disabled"] as const).filter((key) => key !== "waiting" || counts.waiting > 0 || status === "waiting").map((key) => {
              const value = key === "total" ? "all" : key;
              const on = status === value;
              return (
                <li key={key}>
                  <button type="button" className={`stat ${on ? "on" : ""}`} aria-pressed={on} onClick={() => setFilter({ status: value === "all" ? null : value })}>
                    <span className="stat-n">{people ? counts[key] : "–"}</span>
                    <span className="stat-l">{t(`stat_${key}`)}</span>
                  </button>
                </li>
              );
            })}
          </ul>

          <section className="card table-card" aria-labelledby="people-h">
            <h2 id="people-h" className="sr-only">{t("peopleTitle")}</h2>
            <div className="toolbar">
              <div className="search">
                <label htmlFor="ps" className="sr-only">{t("findPeople")}</label>
                <svg className="search-icon" width="18" height="18" viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="7" fill="none" stroke="currentColor" strokeWidth="2" /><path d="M20 20l-3.5-3.5" stroke="currentColor" strokeWidth="2" strokeLinecap="round" /></svg>
                <input id="ps" ref={searchRef} type="search" placeholder={t("findPeoplePlaceholder")} value={search} onChange={(e) => setSearch(e.target.value)} aria-keyshortcuts="/" />
                <kbd className="keys-hint" aria-hidden="true">/</kbd>
              </div>
              <div className="filters">
                {tab !== "students" && (
                  <>
                    <label className="sr-only" htmlFor="fr">{t("filterRole")}</label>
                    <select id="fr" value={role} onChange={(e) => setFilter({ role: e.target.value === "all" ? null : e.target.value })}>
                      <option value="all">{t("allRoles")}</option>
                      {TAB_ROLES[tab].map((r) => <option key={r} value={r}>{t(`role_${r}`)}</option>)}
                    </select>
                  </>
                )}
                {classes.length > 0 && (
                  <>
                    <label className="sr-only" htmlFor="fc">{t("filterClass")}</label>
                    <select id="fc" value={classCode} onChange={(e) => setFilter({ class: e.target.value || null })}>
                      <option value="">{t("allClassesFilter")}</option>
                      {classes.map((c) => <option key={c.classCode} value={c.classCode}>{c.name} · {c.classCode}</option>)}
                    </select>
                  </>
                )}
                {filtersOn && <button type="button" className="small ghost" onClick={clearFilters}>{t("clearFilters")}</button>}
              </div>
              <p className="result-count" role="status">{people ? t("resultCount", { n: filtered.length, total: counts.total }) : ""}</p>
            </div>

            {selected.size > 0 && (
              <div className="bulk-bar" role="region" aria-label={t("bulkActions")}>
                <strong>{t("nSelected", { n: selected.size })}</strong>
                {allOnPage && matchingIds.length > selected.size && (
                  <button type="button" className="link" onClick={() => setSelected(new Set(matchingIds))}>{t("selectAllMatching", { n: matchingIds.length })}</button>
                )}
                <span className="spacer" />
                {emailEnabled && <button type="button" className="small" onClick={() => setDialog({ kind: "confirm", action: "email", people: selectedPeople.filter((p) => !p.disabled) })}>{t("sendResetEmail")}</button>}
                <button type="button" className="small" onClick={() => setDialog({ kind: "confirm", action: "enable", people: selectedPeople.filter((p) => p.disabled) })}>{t("enableAccount")}</button>
                <button type="button" className="small danger" onClick={() => setDialog({ kind: "confirm", action: "disable", people: selectedPeople.filter((p) => !p.disabled) })}>{t("disableAccount")}</button>
                <button type="button" className="small ghost" onClick={() => setSelected(new Set())}>{t("clearSelection")}</button>
              </div>
            )}

            {people === null ? <TableSkeleton /> : filtered.length === 0 ? (
              <div className="empty-state">
                {filtersOn ? (
                  <>
                    <h3>{t("noMatchesTitle")}</h3>
                    <p className="muted">{t("noMatchesHelp")}</p>
                    <button type="button" onClick={clearFilters}>{t("clearFilters")}</button>
                  </>
                ) : (
                  <>
                    <h3>{t("noPeopleTitle")}</h3>
                    <p className="muted">{t("noPeopleHelp")}</p>
                    <button type="button" className="primary" onClick={() => setDialog({ kind: "add" })}>{t(`addPerson_${tab}`)}</button>
                  </>
                )}
              </div>
            ) : (
              <table className="people-table acct-table">
                <caption className="sr-only">{t("peopleCaption", { from: (current - 1) * pageSize + 1, to: (current - 1) * pageSize + visible.length, n: filtered.length })}</caption>
                <thead>
                  <tr>
                    <th scope="col" className="col-check">
                      <input
                        type="checkbox"
                        aria-label={t("selectPage")}
                        checked={allOnPage}
                        ref={(el) => { if (el) el.indeterminate = someOnPage && !allOnPage; }}
                        onChange={() => setSelected((s) => {
                          const n = new Set(s);
                          for (const id of pageIds) { if (allOnPage) n.delete(id); else n.add(id); }
                          return n;
                        })}
                      />
                    </th>
                    {sortHeader("name", t("colPerson"))}
                    {tab !== "students" && sortHeader("role", t("role"))}
                    <th scope="col">{t("colClasses")}</th>
                    <th scope="col">{t("status")}</th>
                    {sortHeader("last", t("colLastSignIn"), "col-hide-md")}
                    {sortHeader("created", t("colCreated"), "col-hide-lg")}
                    <th scope="col" className="col-actions"><span className="sr-only">{t("colActions")}</span></th>
                  </tr>
                </thead>
                <tbody>
                  {visible.map((p) => {
                    const st = statusOf(p);
                    return (
                      <tr key={p.id} className={selected.has(p.id) ? "is-selected" : undefined}>
                        <td className="col-check">
                          {selectable(p) && <input type="checkbox" aria-label={t("selectPerson", { name: p.name })} checked={selected.has(p.id)} onChange={() => toggle(p.id)} />}
                        </td>
                        <th scope="row" className="col-person">
                          <div className="person">
                            <Avatar name={p.name} />
                            <div className="person-text">
                              <span className="person-name">
                                {p.name}
                                {p.id === me?.id && <span className="you-tag">{t("you")}</span>}
                              </span>
                              <span className="person-email" title={p.email}>{p.email}</span>
                              {!p.approved && <span className="person-signup">{t("selfSignedSchool", { school: p.school ?? "?" })}{p.emailVerified ? "" : ` · ${t("emailUnconfirmed")}`}</span>}
                            </div>
                          </div>
                        </th>
                        {tab !== "students" && <td data-label={t("role")}><span className={`role-badge role-${p.role}`}>{t(`role_${p.role}`)}</span></td>}
                        <td data-label={t("colClasses")}>
                          {p.role === "admin" ? <span className="muted fine">{t("allClasses")}</span> : p.classes.length === 0 ? <span className="muted fine">{t("noClasses")}</span> : (
                            <span className="class-chips">
                              {p.classes.slice(0, 2).map((c) => <Link key={c.classCode} className="chip" href={`/classes/${c.classCode}/members`} title={classes.find((x) => x.classCode === c.classCode)?.name}>{classes.find((x) => x.classCode === c.classCode)?.name ?? c.classCode}</Link>)}
                              {p.classes.length > 2 && <span className="chip" title={p.classes.slice(2).map((c) => c.classCode).join(", ")}>{t("plusN", { n: p.classes.length - 2 })}</span>}
                            </span>
                          )}
                        </td>
                        <td data-label={t("status")}>
                          <span className={`status-pill status-${st}`}><span className="dot" aria-hidden="true" />{t(`status_${st}`)}</span>
                          {st === "waiting" && <button type="button" className="small verify" onClick={() => void verify(p)}>{t("verifyAccount")}<span className="sr-only">: {p.name}</span></button>}
                        </td>
                        <td data-label={t("colLastSignIn")} className="col-hide-md acct-last">
                          {p.lastSignInAt ? <time dateTime={p.lastSignInAt} title={fullDate(p.lastSignInAt)}>{relativeTime(p.lastSignInAt)}</time> : <span className="muted">{t("never")}</span>}
                        </td>
                        <td data-label={t("colCreated")} className="col-hide-lg acct-created"><time dateTime={p.createdAt} title={fullDate(p.createdAt)}>{new Date(p.createdAt).toLocaleDateString([], { dateStyle: "medium" })}</time></td>
                        <td className="col-actions">
                          <MenuButton label={t("actionsFor", { name: p.name })} items={rowActions(p)} />
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            )}

            {people && (
              <Pagination label={t("pagination")} page={current} pageSize={pageSize} total={filtered.length} sizes={PAGE_SIZES}
                onPage={(p) => setQuery({ page: p <= 1 ? null : String(p) })}
                onPageSize={(n) => setQuery({ size: n === 25 ? null : String(n), page: null })} />
            )}
          </section>
          </div>
        </>
      )}

      {dialog?.kind === "add" && (
        <PersonDialog
          classes={classes}
          defaultRole={tab === "students" ? "student" : "teacher"}
          onClose={() => setDialog(null)}
          onCreated={(made) => {
            void load();
            setDialog({ kind: "credentials", title: t("accountCreatedTitle"), people: [made] });
          }}
        />
      )}
      {dialog?.kind === "edit" && (
        <PersonDialog
          person={dialog.person}
          self={dialog.person.id === me?.id}
          classes={classes}
          onClose={() => setDialog(null)}
          onSaved={() => { void load(); setDialog(null); toast(t("savedPerson", { name: dialog.person.name })); }}
        />
      )}
      {dialog?.kind === "delete" && (
        <DeletePersonDialog
          person={dialog.person}
          onClose={() => setDialog(null)}
          onDeleted={() => {
            const gone = dialog.person;
            setDialog(null);
            setSelected((s) => new Set([...s].filter((id) => id !== gone.id)));
            toast(t("deletedPerson", { name: gone.name }));
            void load();
          }}
        />
      )}
      {dialog?.kind === "import" && (
        <ImportDialog
          classes={classes}
          existing={new Set((people ?? []).map((p) => p.email))}
          onClose={() => { setDialog(null); void load(); }}
        />
      )}
      {dialog?.kind === "credentials" && <CredentialsDialog title={dialog.title} people={dialog.people} onClose={() => setDialog(null)} />}
      {dialog?.kind === "confirm" && (
        <ConfirmDialog
          action={dialog.action}
          people={dialog.people}
          onClose={() => setDialog(null)}
          onDone={(result) => {
            void load();
            setSelected(new Set());
            if (result.passwords.length) setDialog({ kind: "credentials", title: t("tempPasswordsTitle"), people: result.passwords });
            else setDialog(null);
            if (result.message) toast(result.message, result.failed ? "error" : "ok");
          }}
        />
      )}
    </div>
  );
}

function TableSkeleton() {
  return (
    <div className="table-skeleton" role="status" aria-label={t("loading")}>
      {Array.from({ length: 6 }, (_, i) => (
        <div key={i} className="sk-row"><span className="sk-avatar" /><span className="skeleton" style={{ width: `${40 + ((i * 17) % 35)}%` }} /></div>
      ))}
    </div>
  );
}

// ---------------------------------------------------------------- role picker

function RolePicker({ value, onChange, disabled, name }: { value: Role; onChange: (r: Role) => void; disabled?: boolean; name: string }) {
  return (
    <fieldset className="role-picker" disabled={disabled}>
      <legend>{t("role")}</legend>
      {ROLES.map((r) => (
        <label key={r} className={`role-option ${value === r ? "on" : ""}`}>
          <input type="radio" name={name} value={r} checked={value === r} onChange={() => onChange(r)} />
          <span className="role-option-text">
            <span className={`role-badge role-${r}`}>{t(`role_${r}`)}</span>
            <span className="muted fine">{t(`roleHelp_${r}` as Key)}</span>
          </span>
        </label>
      ))}
    </fieldset>
  );
}

function ClassPicker({ classes, value, onChange, disabled }: { classes: ClassView[]; value: Set<string>; onChange: (v: Set<string>) => void; disabled?: boolean }) {
  if (classes.length === 0) return <p className="muted fine">{t("noClassesYet")}</p>;
  return (
    <fieldset className="class-picker" disabled={disabled}>
      <legend>{t("colClasses")}</legend>
      <div className="class-picker-list">
        {classes.map((c) => (
          <label key={c.classCode} className="check">
            <input type="checkbox" checked={value.has(c.classCode)} onChange={() => {
              const n = new Set(value);
              if (n.has(c.classCode)) n.delete(c.classCode); else n.add(c.classCode);
              onChange(n);
            }} />
            <span>{c.name} <span className="muted fine">{c.classCode}</span></span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}

/** Adds or removes class memberships so the person belongs to exactly `want`. */
async function syncClasses(email: string, userId: string, role: Role, have: string[], want: Set<string>) {
  const classRole = classRoleFor(role);
  if (!classRole) return;
  for (const code of want) if (!have.includes(code)) await post(`/v1/classes/${code}/members`, { email, role: classRole });
  for (const code of have) if (!want.has(code)) await del(`/v1/classes/${code}/members/${userId}`);
}

// ---------------------------------------------------------------- add / edit

function PersonDialog({ person, self, classes, defaultRole = "teacher", onClose, onCreated, onSaved }: {
  person?: Person;
  defaultRole?: Role;
  self?: boolean;
  classes: ClassView[];
  onClose: () => void;
  onCreated?: (made: { name: string; email: string; role: Role; password: string; invited?: boolean }) => void;
  onSaved?: () => void;
}) {
  const [v, setV] = useState({ email: person?.email ?? "", name: person?.name ?? "", role: person?.role ?? defaultRole, password: "" });
  const [ownPassword, setOwnPassword] = useState(false);
  const [inClasses, setInClasses] = useState<Set<string>>(new Set(person?.classes.map((c) => c.classCode) ?? []));
  const [error, setError] = useState<unknown>(null);
  const [busy, setBusy] = useState(false);
  const fieldError = (path: string) => (error instanceof ApiProblem ? error.problem.errors?.find((e) => e.path === path)?.message : undefined);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      if (person) {
        const changes: Record<string, string> = {};
        if (v.name.trim() !== person.name) changes.name = v.name;
        if (v.email.trim().toLowerCase() !== person.email) changes.email = v.email;
        if (v.role !== person.role && !self) changes.role = v.role;
        if (Object.keys(changes).length) await patch(`/v1/users/${person.id}`, changes);
        // The server keeps memberships when the role changes, except that a student who becomes staff leaves the classes.
        const keep = person.role === "student" && v.role !== "student" ? [] : person.classes.map((c) => c.classCode);
        await syncClasses(v.email.trim().toLowerCase(), person.id, v.role, keep, inClasses);
        onSaved?.();
      } else {
        const r = await post<{ user: Person; temporaryPassword: string; invited?: boolean }>("/v1/users", { email: v.email, name: v.name, role: v.role, ...(ownPassword && v.password ? { password: v.password } : {}) });
        await syncClasses(r.user.email, r.user.id, r.user.role, [], inClasses).catch(() => undefined);
        onCreated?.({ name: r.user.name, email: r.user.email, role: r.user.role, password: r.temporaryPassword, invited: r.invited });
      }
    } catch (err) {
      setError(err);
    } finally {
      setBusy(false);
    }
  }

  const formId = person ? "edit-person" : "add-person";
  return (
    <Modal
      open
      size="lg"
      busy={busy}
      onClose={onClose}
      title={person ? t("editPerson", { name: person.name }) : t("addPerson")}
      description={person ? undefined : t("addPersonHelp")}
      footer={
        <>
          <button type="button" onClick={onClose} disabled={busy}>{t("cancel")}</button>
          <button type="submit" form={formId} className="primary" disabled={busy || !v.email.trim() || !v.name.trim()}>
            {busy ? t("working") : person ? t("saveChanges") : t("createAccount")}
          </button>
        </>
      }
    >
      <form id={formId} className="stack" onSubmit={(e) => void submit(e)} noValidate>
        <ErrorAlert error={error} />
        <div className="grid-2">
          <Field id={`${formId}-n`} label={t("fullName")} error={fieldError("/name")}>
            <input id={`${formId}-n`} autoComplete="off" required value={v.name} onChange={(e) => setV({ ...v, name: e.target.value })} aria-invalid={!!fieldError("/name") || undefined} />
          </Field>
          <Field id={`${formId}-e`} label={t("email")} error={fieldError("/email")}>
            <input id={`${formId}-e`} type="email" autoComplete="off" spellCheck={false} required value={v.email} onChange={(e) => setV({ ...v, email: e.target.value })} aria-invalid={!!fieldError("/email") || undefined} />
          </Field>
        </div>
        <RolePicker name={`${formId}-role`} value={v.role} disabled={self} onChange={(r) => setV({ ...v, role: r })} />
        {self && <p className="hint">{t("ownRoleHint")}</p>}
        {v.role !== "admin" && <ClassPicker classes={classes} value={inClasses} onChange={setInClasses} />}
        {!person && (
          <fieldset className="pw-choice">
            <legend>{t("temporaryPassword")}</legend>
            <label className="check"><input type="radio" name="pwc" checked={!ownPassword} onChange={() => setOwnPassword(false)} /> {t("pwGenerate")}</label>
            <label className="check"><input type="radio" name="pwc" checked={ownPassword} onChange={() => setOwnPassword(true)} /> {t("pwChoose")}</label>
            {ownPassword && (
              <Field id={`${formId}-p`} label={t("temporaryPassword")} error={fieldError("/password")}>
                <input id={`${formId}-p`} type="text" autoComplete="off" spellCheck={false} value={v.password} onChange={(e) => setV({ ...v, password: e.target.value })} />
              </Field>
            )}
            <p className="hint">{t("pwFirstSignIn")}</p>
          </fieldset>
        )}
      </form>
    </Modal>
  );
}

// ---------------------------------------------------------------- credentials (shown once)

function CredentialsDialog({ title, people, onClose }: { title: string; people: { name: string; email: string; role: Role; password: string; invited?: boolean }[]; onClose: () => void }) {
  const [copied, setCopied] = useState<string | null>(null);
  const text = (p: (typeof people)[number]) => `${t("credName")}: ${p.name}\n${t("credEmail")}: ${p.email}\n${t("credPassword")}: ${p.password}\n${t("credWhere")}: ${signInUrl(p.role)}\n${t("credNote")}`;
  const copy = async (key: string, value: string) => {
    await navigator.clipboard?.writeText(value);
    setCopied(key);
  };
  return (
    <Modal
      open
      size={people.length > 1 ? "lg" : "md"}
      onClose={onClose}
      title={title}
      description={<p className="notice" role="note">{t("shownOnceWarning")}</p>}
      footer={
        <>
          {people.length > 1 && (
            <button type="button" onClick={() => download("sign-in-details.csv", toCsv([["name", "email", "role", "temporaryPassword", "signInAt"], ...people.map((p) => [p.name, p.email, p.role, p.password, signInUrl(p.role)])]))}>
              {t("downloadCsv")}
            </button>
          )}
          <button type="button" className="primary" onClick={onClose}>{t("done")}</button>
        </>
      }
    >
      {people.some((p) => p.invited) && <p className="notice" role="status">{t("invitedNote")}</p>}
      <ul className="cred-list">
        {people.map((p) => (
          <li key={p.email} className="cred">
            <div className="person">
              <Avatar name={p.name} />
              <div className="person-text"><span className="person-name">{p.name}</span><span className="person-email">{p.email}</span></div>
            </div>
            <div className="cred-secret">
              <span className="muted fine">{t("temporaryPassword")}</span>
              <code className="secret-code">{p.password}</code>
            </div>
            <div className="row">
              <button type="button" className="small" onClick={() => void copy(`p-${p.email}`, p.password)}>{copied === `p-${p.email}` ? t("copied") : t("copyPassword")}</button>
              <button type="button" className="small" onClick={() => void copy(`a-${p.email}`, text(p))}>{copied === `a-${p.email}` ? t("copied") : t("copyDetails")}</button>
            </div>
          </li>
        ))}
      </ul>
      <p className="sr-only" role="status">{copied ? t("copied") : ""}</p>
    </Modal>
  );
}

// ---------------------------------------------------------------- confirmations and bulk actions

function ConfirmDialog({ action, people, onClose, onDone }: {
  action: BulkAction;
  people: Person[];
  onClose: () => void;
  onDone: (r: { message: string; failed: number; passwords: { name: string; email: string; role: Role; password: string }[] }) => void;
}) {
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState(0);
  const n = people.length;
  const one = n === 1 ? people[0] : null;
  const copy: Record<BulkAction, { title: Key; body: Key; button: Key; done: Key }> = {
    disable: { title: "confirmDisableTitle", body: "confirmDisableBody", button: "disableAccount", done: "doneDisabled" },
    enable: { title: "confirmEnableTitle", body: "confirmEnableBody", button: "enableAccount", done: "doneEnabled" },
    email: { title: "confirmEmailTitle", body: "confirmEmailBody", button: "sendResetEmail", done: "doneEmailed" },
    temporary: { title: "confirmTempTitle", body: "confirmTempBody", button: "setTempPassword", done: "doneTemp" },
  };
  const c = copy[action];

  async function run() {
    setBusy(true);
    const passwords: { name: string; email: string; role: Role; password: string }[] = [];
    const failed = await runAll(people, async (p) => {
      if (action === "disable" || action === "enable") await patch(`/v1/users/${p.id}`, { disabled: action === "disable" });
      else if (action === "email") await post(`/v1/users/${p.id}/password`, { mode: "email" });
      else {
        const r = await post<{ temporaryPassword: string }>(`/v1/users/${p.id}/password`, { mode: "temporary" });
        passwords.push({ name: p.name, email: p.email, role: p.role, password: r.temporaryPassword });
      }
    }, setProgress);
    setBusy(false);
    const ok = n - failed.length;
    const message = failed.length
      ? t("bulkPartial", { ok, failed: failed.length, reason: failed[0].message })
      : t(c.done, { n: ok, name: one?.name ?? "" });
    onDone({ message, failed: failed.length, passwords });
  }

  return (
    <Modal
      open
      size="sm"
      busy={busy}
      onClose={onClose}
      title={t(c.title, { n, name: one?.name ?? "" })}
      footer={
        <>
          <button type="button" onClick={onClose} disabled={busy}>{t("cancel")}</button>
          <button type="button" className={action === "disable" ? "danger-solid" : "primary"} disabled={busy || n === 0} onClick={() => void run()}>
            {busy ? t("working") : n > 1 ? t("applyToN", { action: t(c.button), n }) : t(c.button)}
          </button>
        </>
      }
    >
      {n === 0 ? <p>{t("nothingToChange")}</p> : (
        <>
          <p>{t(c.body, { n, name: one?.name ?? "", email: one?.email ?? "" })}</p>
          {n > 1 && (
            <ul className="confirm-list">
              {people.slice(0, 5).map((p) => <li key={p.id}>{p.name} <span className="muted">{p.email}</span></li>)}
              {n > 5 && <li className="muted">{t("andNMore", { n: n - 5 })}</li>}
            </ul>
          )}
          {busy && n > 1 && <progress max={n} value={progress} aria-label={t("progress")}>{progress}/{n}</progress>}
        </>
      )}
    </Modal>
  );
}

/** Deleting someone for good. Their email has to be typed, so it cannot happen by a stray click on the wrong row. */
function DeletePersonDialog({ person, onClose, onDeleted }: { person: Person; onClose: () => void; onDeleted: () => void }) {
  const [typed, setTyped] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const matches = typed.trim().toLowerCase() === person.email;

  async function remove() {
    setBusy(true);
    setError(null);
    try {
      await api(`/v1/users/${person.id}`, { method: "DELETE", json: { confirmEmail: typed.trim() } });
      onDeleted();
    } catch (e) {
      setError(e);
      setBusy(false);
    }
  }

  return (
    <Modal open size="sm" busy={busy} onClose={onClose} title={t("deletePersonTitle", { name: person.name })} description={t("deletePersonBody")}
      footer={
        <>
          <button type="button" onClick={onClose} disabled={busy}>{t("cancel")}</button>
          <button type="submit" form="delete-person" className="danger-solid" disabled={busy || !matches}>{busy ? t("working") : t("deletePersonButton")}</button>
        </>
      }>
      <form id="delete-person" className="stack" onSubmit={(e) => { e.preventDefault(); if (matches && !busy) void remove(); }}>
        <p className="muted">{t(person.role === "student" ? "deletePersonStudent" : "deletePersonStaff")}</p>
        {error ? <p className="notice bad" role="alert">{messageOf(error)}</p> : null}
        <Field id="delete-person-email" label={t("deletePersonType", { email: person.email })}>
          <input id="delete-person-email" autoComplete="off" autoCapitalize="none" spellCheck={false} value={typed} onChange={(e) => setTyped(e.target.value)} />
        </Field>
      </form>
    </Modal>
  );
}

// ---------------------------------------------------------------- CSV import

type ImportRow = { line: number; email: string; name: string; role: Role; classes: string[]; password: string; problems: string[] };
const TEMPLATE = "email,name,role,classes,password\r\nasha.k@school.example,Asha Kumar,student,K7M2QX,\r\nravi.t@school.example,Ravi Teja,teacher,K7M2QX;P3R8TW,\r\n";

function ImportDialog({ classes, existing, onClose }: { classes: ClassView[]; existing: Set<string>; onClose: () => void }) {
  const toast = useToast();
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState(0);
  const [result, setResult] = useState<{ made: { name: string; email: string; role: Role; password: string; invited?: boolean }[]; failed: { row: ImportRow; message: string }[] } | null>(null);
  const codes = useMemo(() => new Set(classes.map((c) => c.classCode)), [classes]);

  const rows = useMemo((): ImportRow[] => {
    if (!text.trim()) return [];
    const data = parseCsv(text);
    const head = data[0]?.map((h) => h.toLowerCase().replace(/[^a-z]/g, "")) ?? [];
    const hasHeader = head.includes("email");
    const col = (names: string[], fallback: number) => {
      const i = head.findIndex((h) => names.includes(h));
      return hasHeader ? i : fallback;
    };
    const ci = { email: col(["email", "emailaddress"], 0), name: col(["name", "fullname"], 1), role: col(["role"], 2), classes: col(["classes", "class", "classcode", "classcodes"], 3), password: col(["password", "temporarypassword"], 4) };
    const seen = new Set<string>();
    return data.slice(hasHeader ? 1 : 0).map((r, i) => {
      const get = (k: keyof typeof ci) => (ci[k] >= 0 ? r[ci[k]] ?? "" : "");
      const email = get("email").toLowerCase();
      const roleRaw = get("role").toLowerCase() || "student";
      const cls = get("classes").split(/[;|\s]+/).map((x) => x.trim().toUpperCase()).filter(Boolean);
      const problems: string[] = [];
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) problems.push(t("csvBadEmail"));
      else if (existing.has(email)) problems.push(t("csvExists"));
      else if (seen.has(email)) problems.push(t("csvDuplicate"));
      if (get("name").trim().length < 2) problems.push(t("csvNoName"));
      if (!ROLES.includes(roleRaw as Role)) problems.push(t("csvBadRole", { role: roleRaw }));
      const unknown = cls.filter((c) => !codes.has(c));
      if (unknown.length) problems.push(t("csvUnknownClass", { codes: unknown.join(", ") }));
      if (roleRaw === "admin" && cls.length) problems.push(t("csvAdminClasses"));
      seen.add(email);
      return { line: i + (hasHeader ? 2 : 1), email, name: get("name"), role: (ROLES.includes(roleRaw as Role) ? roleRaw : "student") as Role, classes: cls, password: get("password"), problems };
    });
  }, [text, existing, codes]);

  const good = rows.filter((r) => !r.problems.length);
  const bad = rows.filter((r) => r.problems.length);

  async function readFile(file: File) {
    if (file.size > 2 * 1024 * 1024) { toast(t("csvTooBig"), "error"); return; }
    setText(await file.text());
  }

  async function run() {
    setBusy(true);
    setProgress(0);
    const made: { name: string; email: string; role: Role; password: string; invited?: boolean }[] = [];
    const failed = await runAll(good, async (r) => {
      const res = await post<{ user: Person; temporaryPassword: string; invited?: boolean }>("/v1/users", { email: r.email, name: r.name, role: r.role, ...(r.password ? { password: r.password } : {}) });
      made.push({ name: res.user.name, email: res.user.email, role: res.user.role, password: res.temporaryPassword, invited: res.invited });
      await syncClasses(res.user.email, res.user.id, res.user.role, [], new Set(r.classes));
    }, setProgress);
    setResult({ made, failed: failed.map((f) => ({ row: f.item, message: f.message })) });
    setBusy(false);
  }

  if (result) {
    return (
      <Modal
        open
        size="lg"
        onClose={onClose}
        title={t("importDoneTitle")}
        description={<p className="notice" role="note">{t("shownOnceWarning")}</p>}
        footer={
          <>
            {result.made.length > 0 && (
              <button type="button" className="primary" onClick={() => download("sign-in-details.csv", toCsv([["name", "email", "role", "temporaryPassword", "signInAt"], ...result.made.map((p) => [p.name, p.email, p.role, p.password, signInUrl(p.role)])]))}>
                {t("downloadCsv")}
              </button>
            )}
            <button type="button" onClick={onClose}>{t("done")}</button>
          </>
        }
      >
        <p role="status"><strong>{t("importCreated", { n: result.made.length })}</strong>{result.failed.length > 0 && ` · ${t("importFailed", { n: result.failed.length })}`}</p>
        {result.made.some((p) => p.invited) && <p className="notice" role="status">{t("invitedNote")}</p>}
        {result.failed.length > 0 && (
          <ul className="problem-list">
            {result.failed.map((f) => <li key={f.row.line}>{t("csvLine", { n: f.row.line })} {f.row.email}: {f.message}</li>)}
          </ul>
        )}
      </Modal>
    );
  }

  return (
    <Modal
      open
      size="lg"
      busy={busy}
      onClose={onClose}
      title={t("importTitle")}
      description={t("importHelp")}
      footer={
        <>
          <button type="button" onClick={onClose} disabled={busy}>{t("cancel")}</button>
          <button type="button" className="primary" disabled={busy || good.length === 0} onClick={() => void run()}>
            {busy ? t("importing", { done: progress, n: good.length }) : t("importN", { n: good.length })}
          </button>
        </>
      }
    >
      <div className="stack">
        <div className="row">
          <label className="btn file-btn">
            {t("chooseFile")}
            <input type="file" accept=".csv,text/csv" className="sr-only" onChange={(e) => { const f = e.target.files?.[0]; if (f) void readFile(f); }} />
          </label>
          <button type="button" className="small ghost" onClick={() => download("accounts-template.csv", TEMPLATE)}>{t("downloadTemplate")}</button>
        </div>
        <Field id="csv" label={t("pasteCsv")}>
          <textarea id="csv" rows={6} spellCheck={false} className="mono" placeholder={"email,name,role,classes\nasha.k@school.example,Asha Kumar,student,K7M2QX"} value={text} onChange={(e) => setText(e.target.value)} disabled={busy} />
        </Field>
        {busy && <progress max={good.length} value={progress} aria-label={t("progress")} />}
        {rows.length > 0 && (
          <>
            <p role="status">
              <span className="status-pill status-active"><span className="dot" aria-hidden="true" />{t("csvReady", { n: good.length })}</span>{" "}
              {bad.length > 0 && <span className="status-pill status-disabled"><span className="dot" aria-hidden="true" />{t("csvProblems", { n: bad.length })}</span>}
            </p>
            <div className="preview-wrap">
              <table className="preview-table">
                <thead><tr><th scope="col">#</th><th scope="col">{t("email")}</th><th scope="col">{t("fullName")}</th><th scope="col">{t("role")}</th><th scope="col">{t("colClasses")}</th><th scope="col">{t("status")}</th></tr></thead>
                <tbody>
                  {rows.slice(0, 200).map((r) => (
                    <tr key={r.line} className={r.problems.length ? "row-bad" : undefined}>
                      <td>{r.line}</td><td>{r.email}</td><td>{r.name}</td><td>{t(`role_${r.role}`)}</td><td>{r.classes.join(", ")}</td>
                      <td>{r.problems.length ? <span className="danger-text">{r.problems.join(" ")}</span> : <span className="ok-text">{t("csvOk")}</span>}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {rows.length > 200 && <p className="muted fine">{t("csvPreviewLimit", { n: rows.length })}</p>}
          </>
        )}
      </div>
    </Modal>
  );
}
