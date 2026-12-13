"use client";

import { useCallback, useEffect, useState } from "react";
import { t, type Key } from "@/i18n";
import { ErrorAlert, Loading, fmtWhen } from "@/components/common";
import { Breadcrumb, Modal, Pagination, usePaged } from "@/components/ui";
import { del, get, patch } from "@/lib/web/api";
import { useMe } from "@/lib/web/me";
import { useOverview } from "@/lib/web/overview";
import type { InquiryView } from "@/lib/service/inquiries";

const PER_PAGE = 10;

/** What visitors sent from the public contact page. Admins only. */
export default function Messages() {
  const me = useMe();
  const { reload } = useOverview();
  const [list, setList] = useState<InquiryView[] | null>(null);
  const [error, setError] = useState<unknown>(null);
  const [removing, setRemoving] = useState<InquiryView | null>(null);
  const paged = usePaged(list ?? [], PER_PAGE);

  const load = useCallback(() => get<{ inquiries: InquiryView[] }>("/v1/inquiries").then((r) => setList(r.inquiries)).catch(setError), []);
  useEffect(() => { if (me?.role === "admin") void load(); }, [me?.role, load]);

  const change = (work: Promise<unknown>) => {
    setError(null);
    void work.then(load).then(reload).catch(setError);
  };

  if (me && me.role !== "admin") return <div className="page"><p className="notice">{t("adminOnly")}</p></div>;

  return (
    <div className="page page-narrow">
      <Breadcrumb items={[{ href: "/admin", label: t("navAdmin") }, { label: t("messagesTitle") }]} />
      <header className="page-head">
        <div>
          <h1>{t("messagesTitle")}</h1>
          <p className="muted">{t("messagesHelp")}</p>
        </div>
      </header>
      <ErrorAlert error={error} />
      {!list ? <Loading /> : list.length === 0 ? <p className="card">{t("messagesNone")}</p> : (
        <ul className="messages">
          {paged.visible.map((m) => (
            <li key={m.id} className="card stack">
              <div className="row">
                <h2>{t("msgFrom", { name: m.name })}</h2>
                <span className={`chip ${m.handled ? "ok" : "warn"}`}>{t(m.handled ? "msgDone" : "msgNew")}</span>
                <span className="spacer" />
                <time className="muted fine" dateTime={m.createdAt}>{fmtWhen(m.createdAt)}</time>
              </div>
              <p className="muted fine">{t(`topic_${m.topic}` as Key)} · {m.email}{m.school ? ` · ${m.school}` : ""}</p>
              <p className="message-text">{m.message}</p>
              <div className="row">
                <a className="btn small" href={`mailto:${m.email}?subject=${encodeURIComponent("Re: your message to us")}`}>{t("msgReply")}<span className="sr-only">: {m.name}</span></a>
                <button type="button" className="small" onClick={() => change(patch(`/v1/inquiries/${m.id}`, { handled: !m.handled }))}>{t(m.handled ? "msgReopen" : "msgHandled")}<span className="sr-only">: {m.name}</span></button>
                <button type="button" className="small danger" onClick={() => setRemoving(m)}>{t("msgDelete")}<span className="sr-only">: {m.name}</span></button>
              </div>
            </li>
          ))}
        </ul>
      )}
      {list && list.length > PER_PAGE && <Pagination label={t("messagesTitle")} page={paged.page} pageSize={PER_PAGE} total={list.length} onPage={paged.setPage} />}
      {removing && (
        <Modal open size="sm" title={t("msgDelete")} description={t("msgDeleteConfirm")} onClose={() => setRemoving(null)}
          footer={
            <>
              <button type="button" onClick={() => setRemoving(null)}>{t("cancel")}</button>
              <button type="button" className="danger" onClick={() => { change(del(`/v1/inquiries/${removing.id}`)); setRemoving(null); }}>{t("msgDelete")}</button>
            </>
          }>
          <p>{t("msgFrom", { name: removing.name })}</p>
        </Modal>
      )}
    </div>
  );
}
