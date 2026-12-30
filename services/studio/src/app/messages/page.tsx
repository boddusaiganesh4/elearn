"use client";

/**
 * Every question students sent, as chats: the list, one chat, and the part of the book it is about. A question carries no
 * name, so a chat is one question with its follow-ups, never one student's whole history.
 */
import { useSearchParams } from "next/navigation";
import { Suspense, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Blank } from "@/components/Blank";
import { ErrorAlert, Loading, fmtWhen } from "@/components/common";
import { Icon } from "@/components/icons";
import { QaForm, splitQuote } from "@/components/QuestionBits";
import { published, QuestionPage } from "@/components/QuestionPage";
import { Breadcrumb, Modal, ToastProvider, useToast } from "@/components/ui";
import { t } from "@/i18n";
import { chapterPath, get, post } from "@/lib/web/api";
import { classTone } from "@/lib/web/classTheme";
import { countText } from "@/lib/web/groups";
import { plainText } from "@/lib/web/markers";
import { classRoleOf, useMe } from "@/lib/web/me";
import { useOverview } from "@/lib/web/overview";
import { setQuery } from "@/lib/web/urlState";
import type { ClassView, Insights } from "@/lib/types";
import "../pages.css";
import "./messages.css";

type Question = Insights["escalatedQuestions"][number] & { classCode: string };
type Thread = { key: string; classCode: string; chapterId?: string; items: Question[]; waiting: Question[]; latest: string };
type Typed = { text: string; ai?: boolean; cites?: string[] };
type Names = (q: { classCode: string; chapterId?: string }) => { cls?: ClassView; label: string; short: string; chapter: string };

const SHOW = ["all", "waiting", "answered"] as const;
type Show = (typeof SHOW)[number];

/** Short replies in the class's own language. Classes in other languages get none rather than a guessed translation. */
const QUICK: Record<string, string[]> = {
  en: ["Good question!", "Please read this part once more.", "We will look at it together in class."],
  hi: ["अच्छा सवाल!", "यह भाग एक बार फिर पढ़ो।", "कक्षा में मिलकर देखेंगे।"],
  te: ["మంచి ప్రశ్న!", "ఈ భాగాన్ని మరోసారి చదవండి.", "తరగతిలో కలిసి చూద్దాం."],
  kn: ["ಒಳ್ಳೆಯ ಪ್ರಶ್ನೆ!", "ಈ ಭಾಗವನ್ನು ಮತ್ತೊಮ್ಮೆ ಓದಿ.", "ತರಗತಿಯಲ್ಲಿ ಒಟ್ಟಿಗೆ ನೋಡೋಣ."],
};

const flat = (s: string) => s.replace(/\s+/g, " ").trim();
const partOf = (q: Question) => q.paragraphIds?.[0];

/** A follow-up joins the chat it quotes, but only when exactly one earlier question fits the quoted words. */
function threadsOf(questions: Question[]): Thread[] {
  const threads: Thread[] = [];
  for (const q of [...questions].sort((a, b) => a.occurredAt.localeCompare(b.occurredAt))) {
    const stem = flat(splitQuote(q.questionText).quoted?.replace(/…$/, "") ?? "");
    const fits = stem ? threads.filter((th) => th.classCode === q.classCode
      && th.items.some((x) => flat(x.replyText ?? "").startsWith(stem) || flat(splitQuote(x.questionText).body).startsWith(stem))) : [];
    if (fits.length === 1) fits[0].items.push(q);
    else threads.push({ key: q.eventId, classCode: q.classCode, chapterId: q.chapterId, items: [q], waiting: [], latest: q.occurredAt });
  }
  for (const th of threads) {
    th.waiting = th.items.filter((q) => !q.replied);
    th.latest = th.items[th.items.length - 1].occurredAt;
  }
  return threads.sort((a, b) => Number(b.waiting.length > 0) - Number(a.waiting.length > 0) || b.latest.localeCompare(a.latest));
}

function dayName(iso: string): string {
  const day = new Date(iso);
  const days = Math.round((new Date().setHours(0, 0, 0, 0) - new Date(iso).setHours(0, 0, 0, 0)) / 86_400_000);
  return days === 0 ? t("chatToday") : days === 1 ? t("chatYesterday") : day.toLocaleDateString([], { day: "numeric", month: "long" });
}

const timeOf = (iso: string) => new Date(iso).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });

/** The paragraph a question is about, from the published chapter. */
function usePart(classCode: string, chapterId?: string, paragraphId?: string): string {
  const [found, setFound] = useState<{ key: string; text: string }>({ key: "", text: "" });
  const key = chapterId && paragraphId ? `${classCode}/${chapterId}/${paragraphId}` : "";
  useEffect(() => {
    if (!key) return;
    let live = true;
    void published(chapterPath(classCode, chapterId!)).then((d) => {
      const p = d?.content.paragraphs.find((x) => x.id === paragraphId);
      if (live) setFound({ key, text: p ? p.sentences.map((s) => plainText(s.standard)).join(" ") : "" });
    });
    return () => { live = false; };
  }, [key, classCode, chapterId, paragraphId]);
  return found.key === key ? found.text : "";
}

function Face({ names, q }: { names: Names; q: { classCode: string } }) {
  const { cls, short } = names(q);
  return <span className={`msg-face tone-${cls ? classTone(cls) : "blue"}`} aria-hidden="true">{short}</span>;
}

// ---------------------------------------------------------------- the list of chats

function ThreadRow({ th, names, on, onOpen }: { th: Thread; names: Names; on: boolean; onOpen: () => void }) {
  const last = th.items[th.items.length - 1];
  const { label, chapter } = names(th);
  return (
    <li>
      <button type="button" className={th.waiting.length ? "msg-row waiting" : "msg-row"} aria-current={on} onClick={onOpen}>
        <Face names={names} q={th} />
        <span className="msg-row-text">
          <span className="msg-row-top"><b>{label}</b><time>{dayName(th.latest) === t("chatToday") ? timeOf(th.latest) : dayName(th.latest)}</time></span>
          <span className="msg-row-bottom">
            <span className="msg-snip" lang="und">{last.replyText ? `${t("chatYou")} ${last.replyText}` : splitQuote(last.questionText).body}</span>
            {th.waiting.length > 0 && <em>{th.waiting.length}<span className="sr-only"> {t("chatShowWaiting")}</span></em>}
          </span>
          <small>{chapter}</small>
        </span>
      </button>
    </li>
  );
}

// ---------------------------------------------------------------- one answer for several questions

function ManyModal({ questions, start, names, onClose, onSent }: {
  questions: Question[];
  start: string[];
  names: Names;
  onClose: () => void;
  onSent: (ids: string[], text: string) => void;
}) {
  const toast = useToast();
  const [picked, setPicked] = useState<string[]>(start);
  const [text, setText] = useState("");
  const [ai, setAi] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const chosen = questions.filter((q) => picked.includes(q.eventId));
  const source = chosen.find((q) => q.chapterId);

  async function suggest() {
    setBusy(true); setError(null);
    try {
      const r = await post<{ answer: string }>(`/v1/classes/${source!.classCode}/questions/${source!.eventId}/suggest`);
      setText(r.answer); setAi(true);
    } catch (e) { setError(e); } finally { setBusy(false); }
  }
  async function send() {
    setBusy(true); setError(null);
    const sent: string[] = [];
    let failed: unknown = null;
    for (const q of chosen) {
      try {
        await post(`/v1/classes/${q.classCode}/questions/${q.eventId}/reply`, { text });
        sent.push(q.eventId);
      } catch (e) { failed = e; }
    }
    if (sent.length) onSent(sent, text.trim());
    if (failed) {
      setError(failed); setBusy(false);
      setPicked(picked.filter((id) => !sent.includes(id)));
      toast(t("chatSomeFailed", { n: chosen.length - sent.length }));
    } else {
      toast(countText(sent.length, "replySent", "chatSentN"));
      onClose();
    }
  }

  return (
    <Modal open onClose={onClose} busy={busy} size="lg" title={t("chatReplyMany")} description={<p>{t("chatEach")}</p>}
      footer={<>
        <button type="button" disabled={busy} onClick={onClose}>{t("cancel")}</button>
        <button type="button" className="primary" disabled={busy || !chosen.length || !text.trim()} onClick={() => void send()}>
          <Icon name="send" size={18} />{countText(chosen.length, "chatSendOne", "chatSendN")}
        </button>
      </>}>
      <ErrorAlert error={error} />
      <div className="msg-many">
        <fieldset>
          <legend>{t("chatChoose")}</legend>
          {questions.map((q) => (
            <label key={q.eventId}>
              <input type="checkbox" checked={picked.includes(q.eventId)}
                onChange={(e) => setPicked(e.target.checked ? [...picked, q.eventId] : picked.filter((id) => id !== q.eventId))} />
              <span><b lang="und">{splitQuote(q.questionText).body}</b><small>{names(q).label} · {names(q).chapter}</small></span>
            </label>
          ))}
        </fieldset>
        <div className="msg-many-write">
          <label htmlFor="msg-many-text">{t("replyLabel")}</label>
          <textarea id="msg-many-text" rows={7} maxLength={1000} lang="und" value={text} onChange={(e) => { setText(e.target.value); setAi(false); }} />
          {ai && <p className="chip warn" role="note">{t("insAiDraft")}</p>}
          {source && <button type="button" className="small" disabled={busy} onClick={() => void suggest()}><Icon name="sparkle" size={16} />{busy ? t("mapRegenBusy") : t("insSuggestReply")}</button>}
        </div>
      </div>
    </Modal>
  );
}

// ---------------------------------------------------------------- one chat

function Bubbles({ th, names }: { th: Thread; names: Names }) {
  const part = usePart(th.classCode, th.chapterId, partOf(th.items[0]));
  const { chapter } = names(th);
  return (
    <>
      {th.items.map((q, i) => {
        const { quoted, body } = splitQuote(q.questionText);
        const newDay = i === 0 || dayName(q.occurredAt) !== dayName(th.items[i - 1].occurredAt);
        return (
          <div key={q.eventId} className="msg-turn">
            {newDay && <p className="msg-day"><span>{dayName(q.occurredAt)}</span></p>}
            <div className="msg-bubble theirs">
              {i === 0 && part && <p className="msg-quote"><b><Icon name="classes" size={14} />{chapter}</b><span lang="und">{part}</span></p>}
              {quoted && th.items.length === 1 && <p className="msg-quote"><b>{t("insAnswering")}</b><span lang="und">{quoted}</span></p>}
              <p lang="und">{body}</p>
              <small><time>{timeOf(q.occurredAt)}</time></small>
            </div>
            {q.replyText && (
              <div className="msg-bubble mine">
                <p lang="und">{q.replyText}</p>
                <small>{t("insSent")}</small>
              </div>
            )}
          </div>
        );
      })}
    </>
  );
}

function Composer({ th, names, typed, onType, onSent }: {
  th: Thread;
  names: Names;
  typed: Record<string, Typed>;
  onType: (id: string, v: Typed) => void;
  onSent: (ids: string[], text: string) => void;
}) {
  const toast = useToast();
  const me = useMe();
  const target = th.waiting[0] ?? th.items[th.items.length - 1];
  const draft = typed[target.eventId] ?? { text: "" };
  const answered = [...th.items].reverse().find((q) => q.replied);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const [qa, setQa] = useState<Question | null>(null);
  const box = useRef<HTMLTextAreaElement>(null);
  const cls = names(th).cls;

  if (classRoleOf(me, th.classCode) !== "teacher") return <p className="msg-viewonly"><Icon name="lock" size={16} />{t("chatViewOnly")}</p>;

  async function suggest() {
    setBusy(true); setError(null);
    try {
      const r = await post<{ answer: string; paragraphIds: string[] }>(`/v1/classes/${th.classCode}/questions/${target.eventId}/suggest`);
      onType(target.eventId, { text: r.answer, ai: true, cites: r.paragraphIds });
      box.current?.focus();
    } catch (e) { setError(e); } finally { setBusy(false); }
  }
  async function send() {
    const text = draft.text.trim();
    if (!text || busy) return;
    setBusy(true); setError(null);
    try {
      await post(`/v1/classes/${th.classCode}/questions/${target.eventId}/reply`, { text });
      onType(target.eventId, { text: "" });
      onSent([target.eventId], text);
      toast(t("replySent"));
    } catch (e) { setError(e); } finally { setBusy(false); }
  }

  return (
    <div className="msg-compose">
      <ErrorAlert error={error} />
      <div className="msg-quick">
        {target.chapterId && <button type="button" className="msg-ai-btn" disabled={busy} onClick={() => void suggest()}><Icon name="sparkle" size={16} />{busy ? t("mapRegenBusy") : t("insSuggestReply")}</button>}
        {(QUICK[cls?.language ?? ""] ?? []).map((q) => (
          <button key={q} type="button" lang={cls?.language} onClick={() => { onType(target.eventId, { ...draft, text: draft.text ? `${draft.text} ${q}` : q }); box.current?.focus(); }}>{q}</button>
        ))}
        {answered?.chapterId && <button type="button" onClick={() => setQa(answered)}><Icon name="plus" size={16} />{t("insAddQaEveryone")}</button>}
      </div>
      {draft.ai && <p className="chip warn" role="note">{t("insAiDraft")}</p>}
      {th.items.length > 1 && <p className="msg-target">{t("chatReplyingTo")} <span lang="und">{splitQuote(target.questionText).body}</span></p>}
      <form className="msg-line" onSubmit={(e) => { e.preventDefault(); void send(); }}>
        <label htmlFor="msg-text" className="sr-only">{t("replyLabel")}</label>
        <textarea ref={box} id="msg-text" rows={1} maxLength={1000} lang="und" placeholder={t("chatType")} value={draft.text}
          onChange={(e) => onType(target.eventId, { ...draft, text: e.target.value, ai: draft.ai && !!e.target.value })}
          onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); void send(); } }} />
        <button className="primary msg-send" aria-label={t("sendReply")} title={t("sendReply")} disabled={busy || !draft.text.trim()}><Icon name="send" size={20} /></button>
      </form>
      {target.replied && <p className="msg-again">{t("chatAgain")}</p>}
      {qa && (
        <Modal open onClose={() => setQa(null)} title={t("insAddQaEveryone")} footer={<button type="button" onClick={() => setQa(null)}>{t("close")}</button>}>
          <QaForm classCode={qa.classCode} chapterId={qa.chapterId!} id={qa.eventId} question={splitQuote(qa.questionText).body}
            initialAnswer={qa.replyText ?? ""} initialCites={qa.paragraphIds ?? []}
            onSaved={() => { setQa(null); toast(t("insQaAdded")); }} />
        </Modal>
      )}
    </div>
  );
}

// ---------------------------------------------------------------- beside the chat

function Aside({ th, threads, names, typed, onOpen, onClose }: {
  th: Thread;
  threads: Thread[];
  names: Names;
  typed: Record<string, Typed>;
  onOpen: (th: Thread) => void;
  onClose: () => void;
}) {
  const me = useMe();
  const [side, setSide] = useState<"about" | "phone">("about");
  const first = th.items[0];
  const target = th.waiting[0] ?? th.items[th.items.length - 1];
  const draft = typed[target.eventId]?.text.trim();
  const part = usePart(th.classCode, th.chapterId, partOf(first));
  const also = threads.filter((x) => x.key !== th.key && x.chapterId === th.chapterId && partOf(first) && x.waiting.some((q) => partOf(q) === partOf(first)));
  return (
    <aside className="msg-aside" aria-label={t("chatAbout")}>
      <div className="msg-aside-top">
        <span className="msg-seg">
          {(["about", "phone"] as const).map((s) => <button key={s} type="button" aria-pressed={side === s} onClick={() => setSide(s)}>{t(s === "about" ? "chatAbout" : "chatPhone")}</button>)}
        </span>
        <button type="button" className="msg-icon msg-close" aria-label={t("close")} onClick={onClose}><Icon name="close" size={18} /></button>
      </div>
      {side === "about" ? (
        <>
          <h3>{t("chatPart")}</h3>
          {partOf(first)
            ? <>
              {part && <p className="msg-part" lang="und">{part}</p>}
              <QuestionPage classCode={th.classCode} chapterId={th.chapterId} paragraphId={partOf(first)} />
            </>
            : <p className="msg-note">{t("chatNoPart")}</p>}
          {also.length > 0 && (
            <>
              <h3>{t("chatAlso")}</h3>
              <ul className="msg-also">
                {also.map((x) => <li key={x.key}><button type="button" lang="und" onClick={() => onOpen(x)}>{splitQuote(x.waiting[0].questionText).body}</button></li>)}
              </ul>
            </>
          )}
          <p className="msg-note"><Icon name="lock" size={15} />{t("chatPrivacy")}</p>
        </>
      ) : (
        <div className="msg-phone">
          <div className="msg-phone-top"><b>{me?.name}</b><small>{t("chatYourTeacher")}</small></div>
          <div className="msg-phone-body">
            {th.items.map((q) => (
              <div key={q.eventId}>
                <p className="me" lang="und">{splitQuote(q.questionText).body}<small>{fmtWhen(q.occurredAt)}</small></p>
                {q.replyText && <p lang="und">{q.replyText}</p>}
              </div>
            ))}
            {draft && <p className="unsent" lang="und">{draft}<small>{t("chatPreview")}</small></p>}
          </div>
        </div>
      )}
    </aside>
  );
}

// ---------------------------------------------------------------- page

export default function MessagesPage() {
  // The open chat and the class live in the address, which needs a Suspense boundary.
  return <Suspense fallback={<div className="page"><Loading /></div>}><ToastProvider><Messages /></ToastProvider></Suspense>;
}

function Messages() {
  const params = useSearchParams();
  const classParam = params.get("class") ?? "";
  const openParam = params.get("question") ?? "";
  const me = useMe();
  const { data, reload } = useOverview();
  const [questions, setQuestions] = useState<Question[] | null>(null);
  const [error, setError] = useState<unknown>(null);
  const [show, setShow] = useState<Show>("all");
  const [find, setFind] = useState("");
  const [typed, setTyped] = useState<Record<string, Typed>>({});
  const [many, setMany] = useState<string[] | null>(null);
  const [aside, setAside] = useState(false);
  const end = useRef<HTMLDivElement>(null);

  const codes = data?.classes.map((c) => c.classCode).join(",");
  useEffect(() => {
    if (codes === undefined) return;
    let stale = false;
    let failed: unknown = null;
    void Promise.all(codes.split(",").filter(Boolean).map((classCode) => get<Insights>(`/v1/classes/${classCode}/insights`)
      .then((i) => i.escalatedQuestions.map((q) => ({ ...q, classCode })))
      .catch((e: unknown) => { failed = e; return [] as Question[]; })))
      .then((all) => { if (!stale) { setQuestions(all.flat()); setError(failed); } });
    return () => { stale = true; };
  }, [codes]);

  const names = useCallback<Names>((q) => {
    const cls = data?.classes.find((c) => c.classCode === q.classCode);
    const section = cls?.section?.trim();
    const group = cls && section ? t("classGroupName", { n: cls.grade, section }) : "";
    return {
      cls,
      label: group ? `${group} · ${cls!.subject}` : cls?.name ?? q.classCode,
      short: cls ? `${cls.grade}${section ? section.slice(0, 1).toUpperCase() : ""}` : "?",
      chapter: data?.chapters.find((c) => c.classCode === q.classCode && c.chapterId === q.chapterId)?.title ?? q.chapterId ?? "",
    };
  }, [data]);

  const threads = useMemo(() => threadsOf(questions ?? []), [questions]);
  const needle = find.trim().toLocaleLowerCase();
  const shown = threads.filter((th) => (!classParam || th.classCode === classParam)
    && (show === "all" || (show === "waiting") === th.waiting.length > 0)
    && (!needle || `${names(th).label} ${names(th).chapter} ${th.items.map((q) => `${q.questionText} ${q.replyText ?? ""}`).join(" ")}`.toLocaleLowerCase().includes(needle)));
  const current = threads.find((th) => th.items.some((q) => q.eventId === openParam)) ?? shown[0];

  const answerable = threads.flatMap((th) => th.waiting)
    .filter((q) => (!classParam || q.classCode === classParam) && classRoleOf(me, q.classCode) === "teacher");
  const waiting = threads.reduce((n, th) => n + (!classParam || th.classCode === classParam ? th.waiting.length : 0), 0);
  // Questions about the same paragraph can usually be answered with one reply.
  const same = [...answerable.reduce((m, q) => {
    const key = partOf(q) ? `${q.classCode}/${q.chapterId}/${partOf(q)}` : "";
    return key ? m.set(key, [...(m.get(key) ?? []), q]) : m;
  }, new Map<string, Question[]>()).values()].filter((g) => g.length > 1);

  const open = (th: Thread) => setQuery({ question: th.key }, { push: !openParam });
  const onSent = (ids: string[], text: string) => {
    setQuestions((all) => all?.map((q) => (ids.includes(q.eventId) ? { ...q, replied: true, replyText: text } : q)) ?? all);
    reload();
  };
  const onType = (id: string, v: Typed) => {
    // Once the teacher starts on a chat it stays open, even as the list re-orders.
    if (current && !openParam) setQuery({ question: current.key });
    setTyped((all) => ({ ...all, [id]: v }));
  };

  const count = current?.items.filter((q) => q.replied).length ?? 0;
  useEffect(() => {
    const box = end.current;
    if (box) box.scrollTop = box.scrollHeight;
  }, [current?.key, current?.items.length, count]);

  const classesAsked = [...new Set(threads.map((th) => th.classCode))];

  return (
    <div className="msg-page">
      <Breadcrumb items={[{ label: t("navMessages") }]} />
      {!data || !questions ? <div className="page"><Loading /></div> : (
        <div className={`msg${openParam ? " in-chat" : ""}${aside ? " with-aside" : ""}`}>
          <section className="msg-list" aria-label={t("navMessages")}>
            <div className="msg-list-head">
              <div className="msg-title">
                <h1>{t("navMessages")}</h1>
                <button type="button" className="primary" disabled={answerable.length < 2} onClick={() => setMany(same[0]?.map((q) => q.eventId) ?? [])}>
                  <Icon name="send" size={16} />{t("chatReplyMany")}
                </button>
              </div>
              <label className="msg-search">
                <Icon name="search" size={17} />
                <span className="sr-only">{t("chatSearch")}</span>
                <input type="search" placeholder={t("chatSearch")} value={find} onChange={(e) => setFind(e.target.value)} />
              </label>
              <div className="msg-filters">
                {SHOW.map((s) => (
                  <button key={s} type="button" aria-pressed={show === s} onClick={() => setShow(s)}>
                    {t(s === "all" ? "chatShowAll" : s === "waiting" ? "chatShowWaiting" : "chatShowAnswered")}
                    {s === "waiting" && waiting > 0 && <em>{waiting}</em>}
                  </button>
                ))}
                {(classesAsked.length > 1 || classParam) && (
                  <select aria-label={t("chatAllClasses")} value={classParam} onChange={(e) => setQuery({ class: e.target.value || null, question: null })}>
                    <option value="">{t("chatAllClasses")}</option>
                    {(classParam && !classesAsked.includes(classParam) ? [classParam, ...classesAsked] : classesAsked)
                      .map((c) => <option key={c} value={c}>{names({ classCode: c }).label}</option>)}
                  </select>
                )}
              </div>
            </div>
            <ErrorAlert error={error} />
            <div className="msg-scroll">
                {show !== "answered" && !needle && same.map((g) => (
                  <button key={g[0].eventId} type="button" className="msg-same" onClick={() => setMany(g.map((q) => q.eventId))}>
                    <Icon name="people" size={20} />
                    <span><b>{t("chatSameN", { n: g.length })}</b><small>{names(g[0]).label} · {t("chatSameHelp")}</small></span>
                    <Icon name="arrow" size={17} />
                  </button>
                ))}
                <ul>{shown.map((th) => <ThreadRow key={th.key} th={th} names={names} on={current?.key === th.key} onOpen={() => open(th)} />)}</ul>
                {!shown.length && <p className="msg-none">{show === "waiting" && !needle ? t("chatNobodyWaiting") : threads.length ? t("chatNothing") : t("noQuestions")}</p>}
            </div>
          </section>

          {current ? (
            <>
              <section className="msg-thread" aria-label={names(current).label}>
                <header>
                  <button type="button" className="msg-icon msg-back" aria-label={t("chatBack")} onClick={() => setQuery({ question: null })}><Icon name="back" size={20} /></button>
                  <Face names={names} q={current} />
                  <div>
                    <h2>{t("insStudent")}</h2>
                    <p>{names(current).label} · {names(current).chapter}</p>
                  </div>
                  <button type="button" className="msg-icon msg-info" aria-pressed={aside} aria-label={t("chatAbout")} onClick={() => setAside(!aside)}><Icon name="info" size={20} /></button>
                </header>
                <div className="msg-turns" ref={end}><Bubbles key={current.key} th={current} names={names} /></div>
                <Composer key={current.key} th={current} names={names} typed={typed} onType={onType} onSent={onSent} />
              </section>
              <Aside th={current} threads={threads} names={names} typed={typed} onOpen={open} onClose={() => setAside(false)} />
            </>
          ) : (
            <div className="msg-empty">
              <Blank icon="chat" title={threads.length ? t("chatPickOne") : t("noQuestions")}>{!threads.length && <p>{t("questionsEmptyHelp")}</p>}</Blank>
            </div>
          )}
          {many && <ManyModal questions={answerable} start={many} names={names} onClose={() => setMany(null)} onSent={onSent} />}
        </div>
      )}
    </div>
  );
}
