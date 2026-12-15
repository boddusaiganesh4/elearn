"use client";

import { useCallback, useEffect, useState } from "react";
import { t, type Key } from "@/i18n";
import { Blank } from "@/components/Blank";
import { ErrorAlert, Loading, fmtWhen } from "@/components/common";
import { Icon } from "@/components/icons";
import { Avatar, Breadcrumb, Modal, Pagination, relativeTime, usePaged } from "@/components/ui";
import { del, get, patch } from "@/lib/web/api";
import { useMe } from "@/lib/web/me";
import { useOverview } from "@/lib/web/overview";
import type { InquiryView } from "@/lib/service/inquiries";
import "../../pages.css";

const PER_PAGE = 10;
const FILTERS = ["all", "new", "done"] as const;
type Filter = (typeof FILTERS)[number];
const FILTER_LABEL: Record<Filter, Key> = { all: "filterAll", new: "msgNew", done: "msgDone" };
const matches = (f: Filter, m: InquiryView) => f === "all" || (f === "done") === m.handled;

/** What visitors sent from the public contact page, as an inbox. Admins only. */
export default function Messages() {
  const me = useMe();
  const { reload } = useOverview();
  const [list, setList] = useState<InquiryView[] | null>(null);
  const [error, setError] = useState<unknown>(null);
  const [removing, setRemoving] = useState<InquiryView | null>(null);
  const [filter, setFilter] = useState<Filter>("all");
  const [search, setSearch] = useState("");
  const [chosen, setChosen] = useState<string>();
  const needle = search.trim().toLowerCase();
  const found = (list ?? []).filter((m) => matches(filter, m) && (!needle || `${m.name} ${m.email} ${m.school ?? ""} ${m.message}`.toLowerCase().includes(needle)));
  const paged = usePaged(found, PER_PAGE, `${filter}/${needle}`);
  const open = found.find((m) => m.id === chosen) ?? paged.visible[0];

  const load = useCallback(() => get<{ inquiries: InquiryView[] }>("/v1/inquiries").then((r) => setList(r.inquiries)).catch(setError), []);
  useEffect(() => { if (me?.role === "admin") void load(); }, [me?.role, load]);

  const change = (work: Promise<unknown>) => {
    setError(null);
    void work.then(load).then(reload).catch(setError);
  };

  if (me && me.role !== "admin") return <div className="page"><p className="notice">{t("adminOnly")}</p></div>;

  return (
    <div className="page messages-page">
      <Breadcrumb items={[{ href: "/admin", label: t("navAdmin") }, { label: t("messagesTitle") }]} />
      <header className="page-head">
        <div>
          <h1>{t("messagesTitle")}</h1>
          <p className="muted">{t("messagesHelp")}</p>
        </div>
      </header>
      <ErrorAlert error={error} />
      {!list ? <Loading /> : list.length === 0 ? <div className="card"><Blank icon="mail" level={2} title={t("messagesNone")}><p>{t("messagesNoneHelp")}</p></Blank></div> : (
        <>
          <div className="msg-bar">
            <div className="msg-filters" role="group" aria-label={t("msgShow")}>
              {FILTERS.map((f) => (
                <button key={f} type="button" aria-pressed={filter === f} onClick={() => setFilter(f)}>
                  {t(FILTER_LABEL[f])} <span className="chip small-chip">{list.filter((m) => matches(f, m)).length}</span>
                </button>
              ))}
            </div>
            <div className="search">
              <label htmlFor="msg-search" className="sr-only">{t("msgSearch")}</label>
              <span className="search-icon" aria-hidden="true"><Icon name="search" size={18} /></span>
              <input id="msg-search" type="search" placeholder={t("msgSearch")} value={search} onChange={(e) => setSearch(e.target.value)} />
            </div>
          </div>
          {!open ? <div className="card"><Blank icon="search" level={2} title={t("msgNoMatch")} /></div> : (
            <div className="msg-split">
              <div className="card msg-list">
                <ul>
                  {paged.visible.map((m) => (
                    <li key={m.id}>
                      <button type="button" aria-current={m.id === open.id} onClick={() => setChosen(m.id)}>
                        <Avatar name={m.name} />
                        <span className="msg-peek">
                          <span className="msg-who"><strong>{m.name}</strong><time dateTime={m.createdAt}>{relativeTime(m.createdAt)}</time></span>
                          <span className="msg-line">{m.message}</span>
                          {!m.handled && <span className="chip warn">{t("msgNew")}</span>}
                        </span>
                      </button>
                    </li>
                  ))}
                </ul>
                <Pagination label={t("messagesTitle")} page={paged.page} pageSize={PER_PAGE} total={found.length} onPage={paged.setPage} />
              </div>
              <article className="card msg-open" aria-labelledby="msg-h">
                <header>
                  <Avatar name={open.name} size={48} />
                  <div>
                    <h2 id="msg-h">{t("msgFrom", { name: open.name })}</h2>
                    <p className="muted fine">{open.email}{open.school ? ` · ${open.school}` : ""}</p>
                  </div>
                  <span className={`chip ${open.handled ? "ok" : "warn"}`}>{t(open.handled ? "msgDone" : "msgNew")}</span>
                </header>
                <p className="muted fine">{t(`topic_${open.topic}` as Key)} · <time dateTime={open.createdAt}>{fmtWhen(open.createdAt)}</time></p>
                <p className="message-text">{open.message}</p>
                <div className="row">
                  <a className="btn primary" href={`mailto:${open.email}?subject=${encodeURIComponent("Re: your message to us")}`}><Icon name="mail" size={18} />{t("msgReply")}<span className="sr-only">: {open.name}</span></a>
                  <button type="button" onClick={() => change(patch(`/v1/inquiries/${open.id}`, { handled: !open.handled }))}>{t(open.handled ? "msgReopen" : "msgHandled")}<span className="sr-only">: {open.name}</span></button>
                  <span className="spacer" />
                  <button type="button" className="danger" onClick={() => setRemoving(open)}>{t("msgDelete")}<span className="sr-only">: {open.name}</span></button>
                </div>
              </article>
            </div>
          )}
        </>
      )}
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
