"use client";

import Link from "next/link";
import { use, useCallback, useEffect, useState } from "react";
import { t } from "@/i18n";
import { ErrorAlert, Field, Loading, fmtWhen } from "@/components/common";
import { DownloadButton } from "@/components/people";
import { Avatar, MenuButton, Modal, ToastProvider, useToast } from "@/components/ui";
import { ApiProblem, del, get, post } from "@/lib/web/api";
import { classRoleOf, useMe, type ClassRole } from "@/lib/web/me";
import type { ClassView } from "@/lib/types";

type Member = { userId: string; name: string; email: string; role: ClassRole; disabled: boolean; addedAt: string };
type Entry = { at: string; userName: string; action: string; chapterId?: string; detail: Record<string, unknown> };
const LEARNER_ORIGIN = process.env.NEXT_PUBLIC_LEARNER_ORIGIN ?? "http://localhost:5105";

/** Teachers, reviewers and students of one class, and the class activity log (plan 3a.2 /classes/:code/members, 5.5). */
export default function MembersPage({ params }: { params: Promise<{ classCode: string }> }) {
  const { classCode } = use(params);
  return <ToastProvider><Members classCode={classCode} /></ToastProvider>;
}

function Members({ classCode }: { classCode: string }) {
  const me = useMe();
  const toast = useToast();
  const canManage = classRoleOf(me, classCode) === "teacher";
  const [cls, setCls] = useState<ClassView | null>(null);
  const [members, setMembers] = useState<Member[] | null>(null);
  const [log, setLog] = useState<Entry[] | null>(null);
  const [error, setError] = useState<unknown>(null);
  const [adding, setAdding] = useState(false);
  const [removing, setRemoving] = useState<Member | null>(null);
  const [made, setMade] = useState<{ name: string; email: string; password: string } | null>(null);

  const load = useCallback(async () => {
    try {
      setCls(await get<ClassView>(`/v1/classes/${classCode}`));
      setMembers(await get<Member[]>(`/v1/classes/${classCode}/members`));
      if (canManage) setLog(await get<Entry[]>(`/v1/classes/${classCode}/audit?limit=100`));
    } catch (e) { setError(e); }
  }, [classCode, canManage]);
  // eslint-disable-next-line react-hooks/set-state-in-effect -- fetch on mount
  useEffect(() => { void load(); }, [load]);

  if (!cls) return <div className="page">{error ? <ErrorAlert error={error} /> : <Loading />}</div>;
  const staff = (members ?? []).filter((m) => m.role !== "student");
  const students = (members ?? []).filter((m) => m.role === "student");

  const list = (rows: Member[], empty: string) => rows.length === 0 ? <p className="muted">{empty}</p> : (
    <ul className="member-list">
      {rows.map((m) => (
        <li key={m.userId} className="member">
          <div className="person">
            <Avatar name={m.name} />
            <div className="person-text">
              <span className="person-name">{m.name}{m.userId === me?.id && <span className="you-tag">{t("you")}</span>}</span>
              <span className="person-email">{m.email}</span>
            </div>
          </div>
          <span className="row">
            <span className={`role-badge role-${m.role}`}>{t(`role_${m.role}`)}</span>
            {m.disabled && <span className="status-pill status-disabled"><span className="dot" aria-hidden="true" />{t("status_disabled")}</span>}
            {canManage && <MenuButton label={t("actionsFor", { name: m.name })} items={[{ label: t("removeFromClass"), danger: true, onSelect: () => setRemoving(m) }]} />}
          </span>
        </li>
      ))}
    </ul>
  );

  return (
    <div className="page">
      <nav aria-label={t("breadcrumb")} className="breadcrumb">
        <ol>
          <li><Link href="/">{t("navClasses")}</Link></li>
          <li><Link href={`/classes/${classCode}`}>{cls.name}</Link></li>
          <li aria-current="page">{t("membersTitle")}</li>
        </ol>
      </nav>
      <header className="page-head">
        <div>
          <h1>{t("membersTitle")}</h1>
          <p className="muted">{t("membersSubtitle", { staff: staff.length, students: students.length })}</p>
        </div>
        {canManage && <button type="button" className="primary" onClick={() => setAdding(true)}><span aria-hidden="true">＋</span> {t("addToClass")}</button>}
      </header>
      <ErrorAlert error={error} />

      {members === null ? <Loading /> : (
        <div className="members-grid">
          <section className="card" aria-labelledby="st-h">
            <h2 id="st-h">{t("staffTitle")} <span className="count">{staff.length}</span></h2>
            {list(staff, t("membersNone"))}
          </section>
          <section className="card" aria-labelledby="sd-h">
            <h2 id="sd-h">{t("studentsTitle")} <span className="count">{students.length}</span></h2>
            {list(students, t("studentsNone"))}
          </section>
        </div>
      )}

      {adding && (
        <AddMemberDialog
          classCode={classCode}
          onClose={() => setAdding(false)}
          onAdded={(r) => {
            setAdding(false);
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

      {canManage && (
        <section className="card stack" aria-labelledby="a-h">
          <div className="row" style={{ justifyContent: "space-between" }}>
            <h2 id="a-h">{t("activityTitle")}</h2>
            <DownloadButton path={`/v1/classes/${classCode}/audit?format=csv&limit=5000`} filename={`activity-${classCode}.csv`} />
          </div>
          {log === null ? <Loading /> : log.length === 0 ? <p>{t("activityNone")}</p> : (
            <table className="table">
              <thead><tr><th scope="col">{t("when")}</th><th scope="col">{t("who")}</th><th scope="col">{t("what")}</th></tr></thead>
              <tbody>
                {log.map((e, i) => (
                  <tr key={`${e.at}-${i}`}>
                    <td><time dateTime={e.at}>{fmtWhen(e.at)}</time></td>
                    <td>{e.userName}</td>
                    <td>{t(`audit_${e.action}` as never) || e.action}{e.chapterId ? ` · ${e.chapterId}` : ""}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </section>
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

