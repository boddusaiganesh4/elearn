/**
 * The chat with the teacher (plan phase 5, UI §8.2). One chat for the class: every question the learner sent, the
 * teacher's replies under them, and the sentences they marked. It works with today's server: one question, one reply.
 */
import { useEffect, useRef, useState, type TouchEvent } from "react";
import { useAudio } from "../audio/AudioProvider";
import { db, type QuestionRow, type ReplyRow } from "../db/db";
import { getLang, t } from "../i18n";
import { useApp } from "../state/app";
import { useChapter } from "../state/chapter";
import { useLive } from "../state/hooks";
import { QUESTION_MAX, sendQuestion } from "../state/questions";
import { back, chapterPath, navigate } from "../state/router";
import { Dock } from "./Footer";
import { syncNow } from "../sync/outbox";
import { stripMarkers } from "../tutor/search";
import { closeSheet, Dialog } from "./Dialog";
import { Icon } from "./Icon";
import { useSpeechRecognition } from "./voice";

/** Room left for the quoted line that goes with a reply. */
const REPLY_MAX = 400;

type Item =
  | { key: string; at: string; kind: "mine"; q: QuestionRow }
  | { key: string; at: string; kind: "theirs"; r: ReplyRow; q?: QuestionRow };

type Quoted = NonNullable<QuestionRow["replyTo"]>;

/** Questions and replies in the order they happened. A reply never comes before its question, whatever the clocks say. */
export function timeline(questions: QuestionRow[], replies: ReplyRow[]): Item[] {
  const asked = new Map(questions.map((q) => [q.id, q]));
  const items: Item[] = [
    ...questions.map((q) => ({ key: `${q.id}.q`, at: q.createdAt, kind: "mine" as const, q })),
    ...replies.map((r) => {
      const q = asked.get(r.eventId);
      return { key: `${r.eventId}.r`, at: q && q.createdAt > r.repliedAt ? q.createdAt : r.repliedAt, kind: "theirs" as const, r, q };
    }),
  ];
  return items.sort((a, b) => a.at.localeCompare(b.at) || (a.kind === b.kind ? 0 : a.kind === "mine" ? -1 : 1));
}

function day(at: string): string {
  const d = new Date(at);
  const today = new Date();
  const yesterday = new Date(today.getFullYear(), today.getMonth(), today.getDate() - 1);
  if (d.toDateString() === today.toDateString()) return t("teacher.today");
  if (d.toDateString() === yesterday.toDateString()) return t("teacher.yesterday");
  return d.toLocaleDateString(getLang(), { day: "numeric", month: "short" });
}

const time = (at: string): string => new Date(at).toLocaleTimeString(getLang(), { hour: "numeric", minute: "2-digit" });

/** A swipe to the right on a message answers it. */
function useSwipe(onSwipe: () => void) {
  const from = useRef<{ x: number; y: number } | null>(null);
  return {
    onTouchStart: (e: TouchEvent) => {
      from.current = { x: e.touches[0].clientX, y: e.touches[0].clientY };
    },
    onTouchEnd: (e: TouchEvent) => {
      const s = from.current;
      from.current = null;
      if (s && e.changedTouches[0].clientX - s.x > 60 && Math.abs(e.changedTouches[0].clientY - s.y) < 40) onSwipe();
    },
  };
}

function Bubble({ id, mine, quote, onQuote, chip, text, at, mark, reacted, onMenu, onReply, flash, unseen }: {
  id: string; mine: boolean; quote?: Quoted; onQuote: (key: string) => void; chip?: React.ReactNode; text: string; at: string;
  mark?: QuestionRow["status"]; reacted?: boolean; onMenu: () => void; onReply: () => void; flash: boolean; unseen?: string;
}) {
  const swipe = useSwipe(onReply);
  return (
    <div id={`m-${id}`} className={`tmsg ${mine ? "out" : "in"}${flash ? " flash" : ""}${reacted ? " reacted" : ""}`} data-unseen={unseen} {...swipe}>
      {quote && (
        <button type="button" className="tmsg-ref" onClick={() => onQuote(`${quote.id}.${quote.teacher ? "r" : "q"}`)}>
          <b>{quote.teacher ? t("teacher.title") : t("ask.you")}</b>
          <span className="one">{quote.text}</span>
        </button>
      )}
      {chip}
      <button type="button" className="tmsg-body" aria-haspopup="dialog" onClick={onMenu}>
        {text}
      </button>
      <span className="tmsg-meta">
        {time(at)}
        {mark && <span aria-hidden="true"> {mark === "sent" ? "✓" : mark === "failed" ? "!" : "◷"}</span>}
        {mark && <span className="sr-only">{t(`teacher.status.${mark}`)}</span>}
      </span>
      {reacted && <span className="tmsg-react" role="img" aria-label={t("teacher.helped_said")}>👍</span>}
    </div>
  );
}

export default function TeacherChat({ message }: { message?: string }) {
  const { data, peek } = useChapter();
  const { stop } = useAudio();
  // The chapter is not read aloud over a chat.
  useEffect(() => stop(), [stop]);
  const app = useApp();
  const lang = data.content.targetLanguage;
  const questions = useLive<QuestionRow[] | undefined>(() => db.questions.toArray(), [], undefined);
  const replies = useLive<ReplyRow[] | undefined>(() => db.replies.toArray(), [], undefined);
  const [draft, setDraft] = useState("");
  const [replyTo, setReplyTo] = useState<Quoted & { chapterId?: string; paragraphIds?: string[] } | null>(null);
  const [attach, setAttach] = useState<string | null>(null);
  const [menu, setMenu] = useState<(Quoted & { chapterId?: string; paragraphIds?: string[] }) | null>(null);
  const [sheet, setSheet] = useState<"attach" | "about" | null>(null);
  const [flash, setFlash] = useState<string | null>(null);
  /** The first reply that was new when the chat was opened keeps its "New reply" line during this visit. */
  const [newFrom, setNewFrom] = useState<string | null>(null);
  const scroller = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const shown = useRef(0);
  const speech = useSpeechRecognition(lang === "hi" ? "hi-IN" : "en-IN", setDraft);

  const items = questions && replies ? timeline(questions, replies) : undefined;
  const imported = data.classCode === "imported";
  const classRow = app.classes.find((c) => c.classCode === data.classCode);
  const className = classRow?.name;
  const teacherName = classRow?.index.teacherName;
  const paragraphs = data.content.paragraphs.filter((p) => p.kind === "text" || p.kind === "list_item");
  const plain = (paragraphId: string): string => {
    const p = data.content.paragraphs.find((x) => x.id === paragraphId);
    return p ? stripMarkers(p.sentences.map((s) => s.standard).join(" ")) : "";
  };
  const partName = (chapterId: string, paragraphId: string): string => {
    const title = app.packs.find((p) => p.chapterId === chapterId)?.manifest.title ?? data.pack.manifest.title;
    const n = chapterId === data.pack.chapterId ? paragraphs.findIndex((p) => p.id === paragraphId) + 1 : Number(paragraphId.replace(/\D/g, ""));
    return n > 0 ? t("teacher.part", { title, n }) : title;
  };

  // Replies are asked for when the chat opens and every half minute while it stays open.
  useEffect(() => {
    void syncNow(data.classCode);
    const timer = window.setInterval(() => void syncNow(data.classCode), 30_000);
    return () => window.clearInterval(timer);
  }, [data.classCode]);

  const jump = (key: string) => {
    const el = document.getElementById(`m-${key}`);
    if (!el) return;
    el.scrollIntoView?.({ block: "center" });
    setFlash(key);
    window.setTimeout(() => setFlash((f) => (f === key ? null : f)), 1600);
  };

  // Opened at the message the link names, else at the first new reply, else at the end; new messages scroll into view.
  useEffect(() => {
    if (!items) return;
    const firstTime = shown.current === 0;
    const added = items.length > shown.current;
    shown.current = items.length;
    const unread = items.find((i) => i.kind === "theirs" && !i.r.seen)?.key;
    if (unread && !newFrom) setNewFrom(unread);
    if (!added) return;
    const target = firstTime ? (message ? `${message}.r` : unread) : undefined;
    if (target && document.getElementById(`m-${target}`)) jump(target);
    else if (scroller.current) scroller.current.scrollTop = scroller.current.scrollHeight;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [items?.length, message]);

  // A reply is read only when it is on the screen.
  useEffect(() => {
    const unseen = scroller.current?.querySelectorAll<HTMLElement>("[data-unseen]");
    if (!unseen?.length || typeof IntersectionObserver === "undefined") return;
    const io = new IntersectionObserver((entries) => {
      for (const e of entries) {
        const id = (e.target as HTMLElement).dataset.unseen;
        if (e.isIntersecting && id) void db.replies.update(id, { seen: true });
      }
    }, { threshold: 0.6 });
    unseen.forEach((el) => io.observe(el));
    return () => io.disconnect();
  }, [replies]);

  const answer = (q: Quoted & { chapterId?: string; paragraphIds?: string[] }) => {
    setReplyTo(q);
    closeSheet(() => setMenu(null));
    window.setTimeout(() => input.current?.focus(), 60);
  };

  /** Where a message belongs: the chapter it is about, at the version on this phone. */
  const contextFor = (chapterId: string | undefined) => {
    const pack = app.packs.find((p) => p.chapterId === chapterId) ?? data.pack;
    return { classCode: data.classCode, chapterId: pack.chapterId, chapterVersion: pack.version };
  };

  const sending = useRef(false);
  const send = async () => {
    if (sending.current) return; // a second tap before the first is saved
    sending.current = true;
    const q = replyTo && { id: replyTo.id, teacher: replyTo.teacher, text: replyTo.text };
    const ok = await sendQuestion(contextFor(attach ? data.pack.chapterId : replyTo?.chapterId), {
      text: draft,
      paragraphIds: attach ? [attach] : replyTo?.paragraphIds,
      replyTo: q ?? undefined,
    }).finally(() => {
      sending.current = false;
    });
    if (!ok) return;
    setDraft("");
    setAttach(null);
    setReplyTo(null);
  };

  const retry = async (q: QuestionRow) => {
    const ok = await sendQuestion(contextFor(q.chapterId), { text: q.text, paragraphIds: q.paragraphIds, replyTo: q.replyTo });
    if (ok) await db.questions.delete(q.id);
  };

  const chip = (q: QuestionRow) => {
    const pid = q.paragraphIds?.[0];
    // A reply carries the part of the message it answers, so the teacher sees it; it is not shown a second time here.
    if (!pid || (q.replyTo && questions?.find((x) => x.id === q.replyTo?.id)?.paragraphIds?.[0] === pid)) return undefined;
    const here = q.chapterId === data.pack.chapterId;
    return (
      <button type="button" className="tmsg-ref" onClick={() => (here ? peek(q.paragraphIds ?? []) : navigate(chapterPath(q.chapterId, "read", { p: pid })))}>
        <b>
          <Icon name="chapter" size={16} /> {partName(q.chapterId, pid)}
        </b>
        {here && (
          <span className="one" lang={lang}>
            {plain(pid)}
          </span>
        )}
      </button>
    );
  };

  const visible = items?.filter((i) => !(i.kind === "mine" && i.q.note));
  const last = items?.[items.length - 1];
  let previousDay = "";

  return (
    <div className="chat-page">
      <header className="chat-top">
        <button type="button" className="icon-btn ghost" onClick={() => back(chapterPath(data.pack.chapterId, "ask"))} aria-label={t("common.back")}>
          <Icon name="back" />
        </button>
        <span className="chat-avatar" aria-hidden="true">
          <Icon name="user" size={22} />
        </span>
        <div className="chat-who">
          <h1>{teacherName || t("teacher.title")}</h1>
          {className && <p>{teacherName ? `${t("teacher.title")} · ${classRow.index.subject}` : className}</p>}
        </div>
        {!app.online && (
          <span className="net off" role="status">
            {t("net.offline")}
          </span>
        )}
        <button type="button" className="icon-btn ghost" onClick={() => setSheet("about")} aria-label={t("teacher.about")}>
          <Icon name="info" />
        </button>
        <Dock small />
      </header>

      <div className="chat-scroll" ref={scroller}>
        <p className="chat-pill">
          <Icon name="lock" size={14} /> {t("teacher.privacy")}
        </p>
        <div className="chat-list" role="log" aria-live="polite" aria-label={t("teacher.messages")}>
          {items?.map((item) => {
            const d = day(item.at);
            const pill = d !== previousDay ? <p className="chat-pill">{d}</p> : null;
            previousDay = d;
            if (item.kind === "mine" && item.q.note) {
              return (
                <div key={item.key} className="chat-group">
                  {pill}
                  <p className="chat-pill">
                    {t("teacher.marked", { what: t(`flag.${item.q.note}`) })}
                    {item.q.status === "waiting" && <span aria-hidden="true"> ◷</span>}
                  </p>
                </div>
              );
            }
            if (item.kind === "mine") {
              const { q } = item;
              const self = { id: q.id, teacher: false, text: q.text, chapterId: q.chapterId, paragraphIds: q.paragraphIds };
              return (
                <div key={item.key} className="chat-group">
                  {pill}
                  <Bubble id={item.key} mine quote={q.replyTo} onQuote={jump} chip={chip(q)} text={q.text} at={q.createdAt} mark={q.status} onMenu={() => setMenu(self)} onReply={() => answer(self)} flash={flash === item.key} />
                  {q.status === "waiting" && <p className="chat-under">{t(app.online ? "teacher.sending" : "teacher.waiting")}</p>}
                  {q.status === "failed" && (
                    <button type="button" className="chat-under retry" onClick={() => void retry(q)}>
                      {t("teacher.retry")}
                    </button>
                  )}
                </div>
              );
            }
            const { r, q } = item;
            const self = { id: r.eventId, teacher: true, text: r.text, chapterId: q?.chapterId, paragraphIds: q?.paragraphIds };
            return (
              <div key={item.key} className="chat-group">
                {pill}
                {newFrom === item.key && <p className="chat-pill new">{t("teacher.new_reply")}</p>}
                <Bubble id={item.key} mine={false} quote={q && !q.note ? { id: q.id, teacher: false, text: q.text } : undefined} onQuote={jump} text={r.text} at={r.repliedAt} reacted={r.helped} onMenu={() => setMenu(self)} onReply={() => answer(self)} flash={flash === item.key} unseen={r.seen ? undefined : r.eventId} />
                {item === last && !r.helped && (
                  <div className="chips chat-quick">
                    <button type="button" className="chip" onClick={() => void db.replies.update(r.eventId, { helped: true })}>
                      👍 {t("teacher.helped")}
                    </button>
                    <button type="button" className="chip" onClick={() => answer(self)}>
                      {t("teacher.doubt")}
                    </button>
                  </div>
                )}
              </div>
            );
          })}
        </div>
        {visible && visible.length === 0 && (
          <div className="chat-empty">
            <p className="big">{t("teacher.empty_title")}</p>
            <p className="muted">{t("teacher.empty")}</p>
            {speech.supported && !imported && <p className="muted small">{t(speech.noteKey)}</p>}
          </div>
        )}
      </div>

      {imported ? (
        <p className="chat-composer muted">{t("flag.no_class")}</p>
      ) : (
        <form
          className="chat-composer"
          onSubmit={(e) => {
            e.preventDefault();
            void send();
          }}
        >
          {visible?.length === 0 && !draft && (
            <div className="chips chat-quick">
              {["teacher.start_understand", "teacher.start_example", "teacher.start_exam"].map((key) => (
                <button key={key} type="button" className="chip" onClick={() => { setDraft(t(key)); input.current?.focus(); }}>
                  {t(key)}
                </button>
              ))}
            </div>
          )}
          {replyTo && (
            <div className="replybar">
              <div>
                <b>{replyTo.teacher ? t("teacher.title") : t("ask.you")}</b>
                <span className="one">{replyTo.text}</span>
              </div>
              <button type="button" className="icon-btn ghost" onClick={() => setReplyTo(null)} aria-label={t("teacher.no_reply")}>
                <Icon name="close" />
              </button>
            </div>
          )}
          {attach && (
            <div className="replybar">
              <div>
                <b>{partName(data.pack.chapterId, attach)}</b>
                <span className="one" lang={lang}>{plain(attach)}</span>
              </div>
              <button type="button" className="icon-btn ghost" onClick={() => setAttach(null)} aria-label={t("teacher.no_attach")}>
                <Icon name="close" />
              </button>
            </div>
          )}
          <div className="chat-line">
            <button type="button" className="icon-btn ghost" onClick={() => setSheet("attach")} aria-label={t("teacher.attach")}>
              <Icon name="plus" />
            </button>
            <input ref={input} value={draft} onChange={(e) => setDraft(e.target.value)} aria-label={t("teacher.input")} placeholder={t("teacher.placeholder")} maxLength={replyTo ? REPLY_MAX : QUESTION_MAX} autoComplete="off" />
            {!draft && speech.supported ? (
              <button type="button" className="chat-go" onClick={speech.listening ? speech.stop : speech.start} aria-pressed={speech.listening} aria-label={t(speech.listening ? "ask.mic_stop" : "teacher.speak")}>
                <Icon name="voice" />
              </button>
            ) : (
              <button type="submit" className="chat-go" disabled={!draft.trim()} aria-label={t("consent.send")}>
                <Icon name="arrow" />
              </button>
            )}
          </div>
          {speech.listening && <p className="muted small">{t(speech.noteKey)}</p>}
          {speech.denied && <p role="alert" className="error-text">{t("voice.denied")}</p>}
        </form>
      )}

      {sheet === "about" && (
        <Dialog sheet title={t("teacher.about")} onClose={() => setSheet(null)}>
          <p>{t("teacher.about_body")}</p>
          {speech.supported && <p className="muted small">{t(speech.noteKey)}</p>}
        </Dialog>
      )}
      {sheet === "attach" && (
        <Dialog sheet title={t("teacher.attach")} onClose={() => setSheet(null)}>
          <div className="attach-list">
            {paragraphs.map((p) => (
              <button key={p.id} type="button" onClick={() => { setAttach(p.id); closeSheet(() => setSheet(null)); }}>
                <b>{partName(data.pack.chapterId, p.id)}</b>
                <span className="one" lang={lang}>{plain(p.id)}</span>
              </button>
            ))}
          </div>
        </Dialog>
      )}
      {menu && (
        <Dialog sheet title={t("teacher.message")} onClose={() => setMenu(null)}>
          <blockquote className="quote">{menu.text}</blockquote>
          <button type="button" className="btn" onClick={() => answer(menu)}>
            {t("teacher.reply")}
          </button>
          <button
            type="button"
            className="btn ghost"
            onClick={() => {
              void navigator.clipboard?.writeText(menu.text).then(() => app.say(t("teacher.copied")), () => undefined);
              closeSheet(() => setMenu(null));
            }}
          >
            {t("teacher.copy")}
          </button>
        </Dialog>
      )}
    </div>
  );
}
