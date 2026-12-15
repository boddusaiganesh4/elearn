"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Suspense, use, useCallback, useEffect, useState } from "react";
import { t } from "@/i18n";
import { ErrorAlert, Field, Loading, fmtWhen } from "@/components/common";
import { Blank, PageProblem } from "@/components/Blank";
import { Icon } from "@/components/icons";
import { DownloadButton } from "@/components/people";
import { Avatar, Breadcrumb, MenuButton, Modal, Pagination, Tabs, ToastProvider, useToast, usePaged } from "@/components/ui";
import { ApiProblem, api, del, get, post } from "@/lib/web/api";
import { setQuery } from "@/lib/web/urlState";
import { classRoleOf, useMe, type ClassRole } from "@/lib/web/me";
import type { ClassView } from "@/lib/types";
import "../../../pages.css";

type Member = { userId: string; name: string; email: string; role: ClassRole; disabled: boolean; addedAt: string };
type Entry = { at: string; userName: string; action: string; chapterId?: string; detail: Record<string, unknown> };
const LEARNER_ORIGIN = process.env.NEXT_PUBLIC_LEARNER_ORIGIN ?? "http://localhost:5105";
const PER_PAGE = 20;
const LOG_PER_PAGE = 25;
type Tab = "students" | "staff" | "activity";

/** Teachers, reviewers and students of one class, and the class activity log (plan 3a.2 /classes/:code/members, 5.5). */
export default function MembersPage({ params }: { params: Promise<{ classCode: string }> }) {
  const { classCode } = use(params);
  // The tab lives in the URL (useSearchParams), which needs a Suspense boundary.
  return <Suspense fallback={<div className="page"><Loading /></div>}><ToastProvider><Members classCode={classCode} /></ToastProvider></Suspense>;
}

type Sort = "name" | "added";

/** One side of the class (students or staff): search, a sortable page of people, and the actions on each. */
function PeopleList({ rows, staff, meId, canManage, onRemove, onAdd }: {
  rows: Member[]; staff: boolean; meId?: string; canManage: boolean; onRemove: (m: Member) => void; onAdd: () => void;
}) {
  const [search, setSearch] = useState("");
  const [sort, setSort] = useState<{ by: Sort; down: boolean }>({ by: "name", down: false });
  const needle = search.trim().toLowerCase();
  const found = rows.filter((m) => !needle || `${m.name} ${m.email}`.toLowerCase().includes(needle))
    .sort((a, b) => (sort.by === "name" ? a.name.localeCompare(b.name) : a.addedAt.localeCompare(b.addedAt)) * (sort.down ? -1 : 1));
  const paged = usePaged(found, PER_PAGE, needle);
  if (rows.length === 0) {
    return (
      <div className="card">
        <Blank icon="people" title={t(staff ? "membersNone" : "studentsNoneTitle")}
          actions={canManage ? <button type="button" className="primary" onClick={onAdd}>{t("addToClass")}</button> : undefined}>
          {!staff && <p>{t("studentsNone")}</p>}
        </Blank>
      </div>
    );
  }
  const header = (by: Sort, label: string) => (
    <th scope="col" aria-sort={sort.by === by ? (sort.down ? "descending" : "ascending") : undefined}>
      <button type="button" className="th-sort" onClick={() => setSort({ by, down: sort.by === by && !sort.down })}>
        {label} <span className={`sort-ind${sort.by === by ? " on" : ""}`} aria-hidden="true">{sort.by === by && sort.down ? "↓" : "↑"}</span>
      </button>
    </th>
  );
  return (
    <section className="card table-card">
      <div className="list-toolbar in-card">
        <div className="search">
          <label htmlFor="ms" className="sr-only">{t("findPeople")}</label>
          <span className="search-icon" aria-hidden="true"><Icon name="search" size={18} /></span>
          <input id="ms" type="search" placeholder={t("findMemberPlaceholder")} value={search} onChange={(e) => setSearch(e.target.value)} />
        </div>
        <p className="result-count" role="status">{t("resultCount", { n: found.length, total: rows.length })}</p>
      </div>
      {found.length === 0 ? <Blank icon="search" title={t("noClassMembersMatch")} /> : (
        <table className="people-table mem-table">
          <thead>
            <tr>
              {header("name", t("colPerson"))}
              {staff && <th scope="col">{t("role")}</th>}
              {header("added", t("colCreated"))}
              {canManage && <th scope="col" className="col-actions"><span className="sr-only">{t("colActions")}</span></th>}
            </tr>
          </thead>
          <tbody>
            {paged.visible.map((m) => (
              <tr key={m.userId}>
                <th scope="row">
                  <div className="person">
                    <Avatar name={m.name} />
                    <div className="person-text">
                      <span className="person-name">
                        {m.name}{m.userId === meId && <span className="you-tag">{t("you")}</span>}
                        {m.disabled && <span className="status-pill status-disabled"><span className="dot" aria-hidden="true" />{t("status_disabled")}</span>}
                      </span>
                      <span className="person-email">{m.email}</span>
                    </div>
                  </div>
                </th>
                {staff && <td><span className={`role-badge role-${m.role}`}>{t(`role_${m.role}`)}</span></td>}
                <td className="mem-date"><time dateTime={m.addedAt}>{new Date(m.addedAt).toLocaleDateString([], { dateStyle: "medium" })}</time></td>
                {canManage && <td className="col-actions"><MenuButton label={t("actionsFor", { name: m.name })} items={[{ label: t("removeFromClass"), danger: true, onSelect: () => onRemove(m) }]} /></td>}
              </tr>
            ))}
          </tbody>
        </table>
      )}
      <Pagination label={t("pagination")} page={paged.page} pageSize={PER_PAGE} total={found.length} onPage={paged.setPage} />
    </section>
  );
}

/** The class activity log, one page at a time from the server. */
function Activity({ classCode }: { classCode: string }) {
  const [page, setPage] = useState(1);
  const [titles, setTitles] = useState<Record<string, string>>({});
  useEffect(() => {
    get<{ chapterId: string; title: string }[]>(`/v1/classes/${classCode}/chapters`).then((c) => setTitles(Object.fromEntries(c.map((x) => [x.chapterId, x.title])))).catch(() => undefined);
  }, [classCode]);
  const [log, setLog] = useState<{ rows: Entry[]; total: number } | null>(null);
  const [error, setError] = useState<unknown>(null);
  useEffect(() => {
    let stale = false;
    api<Entry[]>(`/v1/classes/${classCode}/audit?limit=${LOG_PER_PAGE}&offset=${(page - 1) * LOG_PER_PAGE}`)
      .then((r) => { if (!stale) { setLog({ rows: r.data, total: Number(r.headers.get("X-Total-Count")) || r.data.length }); setError(null); } })
      .catch((e) => { if (!stale) setError(e); });
    return () => { stale = true; };
  }, [classCode, page]);

  return (
    <section className="card table-card" aria-labelledby="a-h">
      <div className="list-toolbar in-card">
        <h2 id="a-h">{t("activityTitle")}</h2>
        <span className="spacer" />
        <DownloadButton path={`/v1/classes/${classCode}/audit?format=csv&limit=5000`} filename={`activity-${classCode}.csv`} />
      </div>
      <ErrorAlert error={error} />
      {log === null ? (error ? null : <Loading />) : log.rows.length === 0 ? <div className="empty-state"><p>{t("activityNone")}</p></div> : (
        <div className="table-wrap">
          <table className="people-table log-table">
            <thead><tr><th scope="col">{t("when")}</th><th scope="col">{t("who")}</th><th scope="col">{t("what")}</th></tr></thead>
            <tbody>
              {log.rows.map((e, i) => (
                <tr key={`${e.at}-${i}`}>
                  <td><time dateTime={e.at}>{fmtWhen(e.at)}</time></td>
                  <td>{e.userName}</td>
                  <td>{t(`audit_${e.action}` as never) || e.action}{e.chapterId ? ` · ${titles[e.chapterId] ?? e.chapterId}` : ""}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {log && <Pagination label={t("activityTitle")} page={page} pageSize={LOG_PER_PAGE} total={log.total} onPage={setPage} />}
    </section>
  );
}

function Members({ classCode }: { classCode: string }) {
  const me = useMe();
  const toast = useToast();
  const canManage = classRoleOf(me, classCode) === "teacher";
  const [cls, setCls] = useState<ClassView | null>(null);
  const [members, setMembers] = useState<Member[] | null>(null);
  const [error, setError] = useState<unknown>(null);
  const [adding, setAdding] = useState(false);
  const [removing, setRemoving] = useState<Member | null>(null);
  const [made, setMade] = useState<{ name: string; email: string; password: string } | null>(null);
  const params = useSearchParams();
  const asked = params.get("tab");
  const tab: Tab = asked === "staff" ? "staff" : asked === "activity" && canManage ? "activity" : "students";
  const setTab = (x: Tab) => setQuery({ tab: x === "students" ? null : x });

  const load = useCallback(async () => {
    try {
      setCls(await get<ClassView>(`/v1/classes/${classCode}`));
      setMembers(await get<Member[]>(`/v1/classes/${classCode}/members`));
    } catch (e) { setError(e); }
  }, [classCode]);
  // eslint-disable-next-line react-hooks/set-state-in-effect -- fetch on mount
  useEffect(() => { void load(); }, [load]);

  if (!cls) return error ? <PageProblem error={error} /> : <div className="page"><Loading /></div>;
  const staff = (members ?? []).filter((m) => m.role !== "student");
  const students = (members ?? []).filter((m) => m.role === "student");

  return (
    <div className="page members-page">
      <Breadcrumb items={[{ href: "/", label: t("navClasses") }, { href: `/classes/${classCode}`, label: cls.name }, { label: t("membersTitle") }]} />
      <header className="page-head">
        <div>
          <h1>{t("membersTitle")}</h1>
          <p className="muted">{t("membersSubtitle", { staff: staff.length, students: students.length })}</p>
        </div>
        <div className="head-actions">
          {canManage && <DownloadButton path={`/v1/classes/${classCode}/members?format=csv`} filename={`class-${classCode}-people.csv`} label={t("downloadPeople")} />}
          {canManage && <button type="button" className="primary" onClick={() => setAdding(true)}><span aria-hidden="true">＋</span> {t("addToClass")}</button>}
        </div>
      </header>
      <ErrorAlert error={error} />

      <section className="card mem-join" aria-labelledby="join-h">
        <span className="stat-icon" aria-hidden="true"><Icon name="card" size={22} /></span>
        <div>
          <h2 id="join-h">{t("classCode")} <code>{cls.classCode}</code></h2>
          <p className="muted">{t("joinHelp")}</p>
        </div>
        <button type="button" onClick={() => void navigator.clipboard?.writeText(cls.classCode).then(() => toast(t("copied")))}>{t("copy")}<span className="sr-only"> {t("classCode")}</span></button>
        <Link className="btn" href={`/classes/${classCode}/card`}><Icon name="printer" size={18} />{t("cardLink")}</Link>
      </section>

      {members === null ? <Loading /> : (
        <>
          <Tabs label={t("membersTitle")} idBase="mem" value={tab} onChange={setTab}
            tabs={[
              { id: "students" as const, label: t("studentsTitle"), count: students.length },
              { id: "staff" as const, label: t("staffTitle"), count: staff.length },
              ...(canManage ? [{ id: "activity" as const, label: t("activityTitle") }] : []),
            ]} />
          <div role="tabpanel" id="mem-panel" aria-labelledby={`mem-tab-${tab}`}>
            {tab === "activity" ? <Activity classCode={classCode} /> : (
              <PeopleList key={tab} rows={tab === "students" ? students : staff} staff={tab === "staff"}
                meId={me?.id} canManage={canManage} onRemove={setRemoving} onAdd={() => setAdding(true)} />
            )}
          </div>
        </>
      )}

      {adding && (
        <AddMemberDialog
          classCode={classCode}
          onClose={() => setAdding(false)}
          onAdded={(r) => {
            setAdding(false);
            setTab(r.member.role === "student" ? "students" : "staff");
            void load();
            if (r.temporaryPassword) setMade({ name: r.member.name, email: r.member.email, password: r.temporaryPassword });
            else toast(t("memberAdded", { name: r.member.name }));
          }}
        />
      )}
      {made && (
        <Modal open size="md" title={t("accountCreatedTitle")} onClose={() => setMade(null)}
          description={<p className="notice" role="note">{t("shownOnceWarning")}</p>}
          footer={<button type="button" className="primary" onClick={() => setMade(null)}>{t("done")}</button>}>
          <div className="cred">
            <div className="person"><Avatar name={made.name} /><div className="person-text"><span className="person-name">{made.name}</span><span className="person-email">{made.email}</span></div></div>
            <div className="cred-secret"><span className="muted fine">{t("temporaryPassword")}</span><code className="secret-code">{made.password}</code></div>
            <p className="hint">{t("studentSignInWhere", { url: LEARNER_ORIGIN })}</p>
            <div className="row">
              <button type="button" className="small" onClick={() => void navigator.clipboard?.writeText(made.password).then(() => toast(t("copied")))}>{t("copyPassword")}</button>
              <button type="button" className="small" onClick={() => void navigator.clipboard?.writeText(`${t("credName")}: ${made.name}\n${t("credEmail")}: ${made.email}\n${t("credPassword")}: ${made.password}\n${t("credWhere")}: ${LEARNER_ORIGIN}\n${t("credNote")}`).then(() => toast(t("copied")))}>{t("copyDetails")}</button>
            </div>
          </div>
        </Modal>
      )}
      {removing && (
        <Modal open size="sm" title={t("removeTitle", { name: removing.name })} onClose={() => setRemoving(null)}
          footer={
            <>
              <button type="button" onClick={() => setRemoving(null)}>{t("cancel")}</button>
              <button type="button" className="danger-solid" onClick={() => {
                const m = removing;
                setRemoving(null);
                void del(`/v1/classes/${classCode}/members/${m.userId}`).then(() => { toast(t("memberRemoved", { name: m.name })); return load(); }).catch((e) => setError(e));
              }}>{t("removeFromClass")}</button>
            </>
          }>
          <p>{t("removeBody")}</p>
        </Modal>
      )}

    </div>
  );
}

function AddMemberDialog({ classCode, onClose, onAdded }: {
  classCode: string;
  onClose: () => void;
  onAdded: (r: { member: Member; temporaryPassword?: string }) => void;
}) {
  const me = useMe();
  const [v, setV] = useState({ email: "", name: "", role: "student" as ClassRole });
  const [error, setError] = useState<unknown>(null);
  const [busy, setBusy] = useState(false);
  const needsName = error instanceof ApiProblem && !!error.problem.errors?.some((e) => e.path === "/name");
  const fieldError = (path: string) => (error instanceof ApiProblem ? error.problem.errors?.find((e) => e.path === path)?.message : undefined);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      onAdded(await post<{ member: Member; temporaryPassword?: string }>(`/v1/classes/${classCode}/members`, { email: v.email, role: v.role, ...(v.name.trim() ? { name: v.name } : {}) }));
    } catch (err) { setError(err); } finally { setBusy(false); }
  }

  return (
    <Modal open size="md" busy={busy} onClose={onClose} title={t("addToClass")} description={t("addMemberHelp")}
      footer={
        <>
          <button type="button" onClick={onClose} disabled={busy}>{t("cancel")}</button>
          <button type="submit" form="add-member" className="primary" disabled={busy || !v.email.trim()}>{busy ? t("working") : t("add")}</button>
        </>
      }>
      <form id="add-member" className="stack" onSubmit={(e) => void submit(e)} noValidate>
        <ErrorAlert error={error} />
        <Field id="am-e" label={t("email")} error={fieldError("/email")}>
          <input id="am-e" type="email" autoComplete="off" spellCheck={false} required value={v.email} onChange={(e) => setV({ ...v, email: e.target.value })} />
        </Field>
        <fieldset className="role-picker">
          <legend>{t("role")}</legend>
          {(["student", "teacher", "reviewer"] as const).map((r) => (
            <label key={r} className={`role-option ${v.role === r ? "on" : ""}`}>
              <input type="radio" name="am-role" checked={v.role === r} onChange={() => setV({ ...v, role: r })} />
              <span className="role-option-text"><span className={`role-badge role-${r}`}>{t(`role_${r}`)}</span><span className="muted fine">{t(`roleHelp_${r}`)}</span></span>
            </label>
          ))}
        </fieldset>
        {(v.role === "student" || me?.role === "admin") && (
          <Field id="am-n" label={t("newPersonName")} error={needsName ? fieldError("/name") : undefined}>
            <input id="am-n" autoComplete="off" value={v.name} onChange={(e) => setV({ ...v, name: e.target.value })} aria-describedby="am-n-help" />
          </Field>
        )}
        <p id="am-n-help" className="hint">{v.role === "student" ? t("newStudentHelp") : t("newStaffHelp")}</p>
      </form>
    </Modal>
  );
}

