"use client";

import Link from "next/link";
import { use, useCallback, useEffect, useState } from "react";
import { t } from "@/i18n";
import { ErrorAlert, Field, Loading, fmtWhen } from "@/components/common";
import { DownloadButton, InviteCode, type Invite } from "@/components/people";
import { del, get, post } from "@/lib/web/api";
import { classRoleOf, isAccount, useMe, type ClassRole } from "@/lib/web/me";
import type { ClassView } from "@/lib/types";

type Member = { userId: string; name: string; role: ClassRole; disabled: boolean; addedAt: string };
type Entry = { at: string; userName: string; action: string; chapterId?: string; detail: Record<string, unknown> };

/** Teachers and reviewers of one class, invites, and the class activity log (plan 3a.2 /classes/:code/members, 5.5). */
export default function MembersPage({ params }: { params: Promise<{ classCode: string }> }) {
  const { classCode } = use(params);
  const me = useMe();
  const canManage = classRoleOf(me, classCode) === "teacher";
  const [cls, setCls] = useState<ClassView | null>(null);
  const [members, setMembers] = useState<Member[] | null>(null);
  const [invites, setInvites] = useState<Invite[]>([]);
  const [log, setLog] = useState<Entry[] | null>(null);
  const [made, setMade] = useState<Invite | null>(null);
  const [role, setRole] = useState<ClassRole>("reviewer");
  const [addName, setAddName] = useState("");
  const [error, setError] = useState<unknown>(null);

  const load = useCallback(async () => {
    try {
      setCls(await get<ClassView>(`/v1/classes/${classCode}`));
      setMembers(await get<Member[]>(`/v1/classes/${classCode}/members`));
      if (canManage) {
        setInvites(await get<Invite[]>(`/v1/invites?classCode=${classCode}`));
        setLog(await get<Entry[]>(`/v1/classes/${classCode}/audit?limit=100`));
      }
    } catch (e) { setError(e); }
  }, [classCode, canManage]);
  // eslint-disable-next-line react-hooks/set-state-in-effect -- fetch on mount
  useEffect(() => { void load(); }, [load]);
  const act = async (fn: () => Promise<void>) => { setError(null); try { await fn(); await load(); } catch (e) { setError(e); } };

  if (!cls) return <div className="page">{error ? <ErrorAlert error={error} /> : <Loading />}</div>;
  return (
    <div className="page">
      <nav aria-label={t("breadcrumb")} className="breadcrumb">
        <ol>
          <li><Link href="/">{t("navClasses")}</Link></li>
          <li><Link href={`/classes/${classCode}`}>{cls.name}</Link></li>
          <li aria-current="page">{t("membersTitle")}</li>
        </ol>
      </nav>
      <h1>{t("membersTitle")}</h1>
      <ErrorAlert error={error} />
      {!isAccount(me) && <p className="notice" role="note">{t("membersSharedNote")}</p>}

      <section className="card stack" aria-labelledby="m-h">
        <h2 id="m-h">{t("membersList")}</h2>
        {members === null ? <Loading /> : members.length === 0 ? <p>{t("membersNone")}</p> : (
          <ul className="list">
            {members.map((m) => (
              <li key={m.userId} className="row" style={{ justifyContent: "space-between" }}>
                <span>
                  <strong>{m.name}</strong> <span className="chip">{t(`role_${m.role}`)}</span>
                  {m.disabled && <span className="chip bad">{t("disabled")}</span>}
                  {m.userId === me?.id && <span className="muted"> ({t("you")})</span>}
                </span>
                {canManage && (
                  <button className="small" onClick={() => void act(() => del(`/v1/classes/${classCode}/members/${m.userId}`))}>
                    {t("remove")}<span className="sr-only"> {m.name}</span>
                  </button>
                )}
              </li>
            ))}
          </ul>
        )}
      </section>

      {canManage && (
        <section className="card stack" aria-labelledby="i-h">
          <h2 id="i-h">{t("inviteToClass")}</h2>
          <p className="hint">{t("inviteClassHelp")}</p>
          <form className="row" onSubmit={(e) => { e.preventDefault(); void act(async () => setMade(await post<Invite>("/v1/invites", { classCode, classRole: role }))); }}>
            <Field id="cr" label={t("role")}>
              <select id="cr" value={role} onChange={(e) => setRole(e.target.value as ClassRole)}>
                <option value="reviewer">{t("role_reviewer")}</option>
                <option value="teacher">{t("role_teacher")}</option>
              </select>
            </Field>
            <button className="primary">{t("createInvite")}</button>
          </form>
          {made?.code && <InviteCode invite={made} />}
          <form className="row" onSubmit={(e) => { e.preventDefault(); void act(async () => { await post(`/v1/classes/${classCode}/members`, { name: addName, role }); setAddName(""); }); }}>
            <Field id="an" label={t("addExisting")}><input id="an" value={addName} onChange={(e) => setAddName(e.target.value)} /></Field>
            <button disabled={!addName.trim()}>{t("add")}</button>
          </form>
          {invites.filter((i) => !i.used).length > 0 && (
            <>
              <h3>{t("openInvites")}</h3>
              <ul className="list">
                {invites.filter((i) => !i.used).map((i) => (
                  <li key={i.id} className="row" style={{ justifyContent: "space-between" }}>
                    <span>{t(`role_${i.role}`)} <span className="muted">{t("expires", { date: fmtWhen(i.expiresAt) })}</span></span>
                    <button className="small" onClick={() => void act(() => del(`/v1/invites/${i.id}`))}>{t("revoke")}</button>
                  </li>
                ))}
              </ul>
            </>
          )}
        </section>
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
