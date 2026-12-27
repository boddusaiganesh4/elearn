/** The Ask tab (plan phase 5, UI §8.1): the tutor as a chat that is kept on the phone, and the way to the teacher. */
import { useCallback, useEffect, useRef, useState } from "react";
import { buildAskRequest } from "../api/tutor";
import { speak } from "../audio/AudioProvider";
import { db, type ChatMessage } from "../db/db";
import { t } from "../i18n";
import { ulid } from "../lib/crypto";
import type { TutorMode } from "../lib/types";
import { useApp } from "../state/app";
import { useChapter } from "../state/chapter";
import { useLive } from "../state/hooks";
import { sendQuestion } from "../state/questions";
import { answerQuestion, type AnswerResult } from "../tutor/answer";
import { stripMarkers } from "../tutor/search";
import { chapterPlace, published } from "../lib/library";
import { chapterArt } from "../lib/look";
import { knownSilent } from "../lib/tts";
import { Avatar } from "./Avatar";
import { closeSheet, Dialog } from "./Dialog";
import { Icon } from "./Icon";
import { Markup } from "./Markup";
import { Row } from "./Rows";
import { Thumb } from "./Scene";
import { useSpeechRecognition } from "./voice";

const MODES: { value: TutorMode; key: string }[] = [
  { value: "new_to_this", key: "ask.mode.new" },
  { value: "guided_hints", key: "ask.mode.hints" },
  { value: "exam_revision", key: "ask.mode.exam" },
  { value: "check_understanding", key: "ask.mode.check" },
];
/** A long chat keeps its latest messages. */
const KEEP = 100;

/** Where an answer comes from: a tap shows those parts of the chapter over the chat. */
function SourceLine({ ids, words, lang }: { ids: string[]; words?: string; lang: string }) {
  const { peek } = useChapter();
  return (
    <button type="button" className="srcline" onClick={() => peek(ids)}>
      <Icon name="chapter" />
      <span className="grow">
        <small>{t("ask.from_chapter")}</small>
        {words && <span className="one" lang={lang}>{words}</span>}
      </span>
      <Icon name="chevron-right" size={18} />
    </button>
  );
}

export function Ask() {
  const ch = useChapter();
  const { data, level } = ch;
  const app = useApp();
  const chapterId = data.pack.chapterId;
  const lang = data.content.targetLanguage;
  /** Null until the saved chat has been read, so it is never overwritten by an empty one. */
  const [msgs, setMsgs] = useState<ChatMessage[] | null>(null);
  const [text, setText] = useState("");
  const [quote, setQuote] = useState<string | null>(null);
  const [mode, setMode] = useState<TutorMode>("new_to_this");
  const [busy, setBusy] = useState(false);
  /** The tutor asked a recall question: the next message is the learner's answer to it. */
  const [answering, setAnswering] = useState(false);
  const [consentFor, setConsentFor] = useState<ChatMessage | null>(null);
  const [sheet, setSheet] = useState<"style" | "menu" | "class" | null>(null);
  const [shared, setShared] = useState<string | null>(null);
  const logRef = useRef<HTMLDivElement>(null);
  const handledNonce = useRef(0);
  /** Raised when the learner stops waiting: an answer that arrives late is dropped. */
  const turn = useRef(0);
  const count = useRef<number | null>(null);
  const pending = useLive(() => db.pending.where("chapterId").equals(chapterId).toArray(), [chapterId], []);
  const unseen = useLive(() => db.replies.filter((r) => !r.seen).count(), [], 0);
  const ctx = { classCode: data.classCode, chapterId, chapterVersion: data.pack.version };
  const list = msgs ?? [];

  useEffect(() => {
    let live = true;
    void db.conversations.get(chapterId).then((c) => live && setMsgs((now) => [...(c?.messages ?? []), ...(now ?? [])]));
    return () => {
      live = false;
    };
  }, [chapterId]);
  useEffect(() => {
    if (msgs) void db.conversations.put({ chapterId, messages: msgs.slice(-KEEP), updatedAt: new Date().toISOString() });
  }, [msgs, chapterId]);

  const push = useCallback((m: Omit<ChatMessage, "id">) => setMsgs((prev) => [...(prev ?? []), { ...m, id: ulid() }]), []);
  const change = (id: string, patch: Partial<ChatMessage>) => setMsgs((prev) => prev?.map((m) => (m.id === id ? { ...m, ...patch } : m)) ?? prev);

  const render = useCallback(
    (question: string, r: AnswerResult, used: TutorMode): void => {
      if (r.kind === "stored") {
        push({ role: "tutor", text: r.item.answer, cites: r.item.paragraphIds, question, grounded: true });
      } else if (r.kind === "tutor") {
        const { response } = r;
        void db.answers.put({ answerId: response.answerId, chapterId, question, response, createdAt: new Date().toISOString() });
        push({
          role: "tutor",
          text: response.answer,
          cites: response.paragraphIds,
          followUps: response.followUps ?? [],
          canEscalate: response.canEscalate,
          grounded: response.grounded,
          live: true,
          question,
          mode: used,
        });
      } else {
        const message = r.reason === "offline" ? t("ask.offline_nohit") : r.reason === "busy" ? t("ask.busy") : t("ask.resting");
        push({ role: "tutor", text: message, cites: r.paragraphIds, fallback: r.reason, canEscalate: true, question });
      }
    },
    [push, chapterId],
  );

  /** Asks the tutor. `use` overrides the chosen style for one turn; `shown` is what the learner's bubble says. */
  const ask = useCallback(
    async (raw: string, { use, shown, about }: { use?: TutorMode; shown?: string; about?: string } = {}) => {
      const question = raw.trim().slice(0, 500);
      if (!question || busy) return;
      const used = use ?? (answering ? "check_understanding" : mode);
      const mine = ++turn.current;
      const turns = list
        .filter((m) => !m.fallback)
        .map((m) => ({ role: m.role, text: stripMarkers(m.role === "learner" ? (m.question ?? m.text) : m.text) }));
      setBusy(true);
      setAnswering(false);
      push({ role: "learner", text: shown ?? question, question, quote: about });
      const request = buildAskRequest({ ...ctx, question, mode: used, level, turns, answerLanguage: data.language === data.classLanguage ? undefined : data.language });
      try {
        const result = await answerQuestion({ question, index: data.index, online: navigator.onLine, request });
        if (mine !== turn.current) return;
        render(question, result, used);
        // A recall question from the tutor waits for the learner's answer (not after the tutor's verdict on one).
        if (used === "check_understanding" && !answering && result.kind === "tutor" && result.response.grounded) setAnswering(true);
      } finally {
        if (mine === turn.current) setBusy(false);
      }
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [busy, mode, answering, level, data.index, data.language, render, push, msgs, data.pack.version],
  );

  const stop = () => {
    turn.current++;
    setBusy(false);
  };

  // "Ask about this" from the text, the map or a quiz puts that part above the box; the learner says what to do with it.
  useEffect(() => {
    if (ch.pendingQuote && ch.pendingQuote.nonce !== handledNonce.current) {
      handledNonce.current = ch.pendingQuote.nonce;
      setQuote(ch.pendingQuote.text);
    }
  }, [ch.pendingQuote]);

  /** What was typed (or a ready chip) together with the quoted part. */
  const askAboutQuote = (words: string) => {
    if (!quote) return void ask(words);
    void ask(`${words}: “${quote.length > 400 ? `${quote.slice(0, 400)}…` : quote}”`, { shown: words, about: quote });
    setQuote(null);
  };

  // A message added while the chat is open comes into view.
  useEffect(() => {
    if (!msgs) return;
    const before = count.current;
    count.current = msgs.length;
    if (before !== null && msgs.length > before) logRef.current?.lastElementChild?.scrollIntoView?.({ block: "nearest" });
  }, [msgs]);
  useEffect(() => {
    if (busy) logRef.current?.lastElementChild?.scrollIntoView?.({ block: "nearest" });
  }, [busy]);

  const conn = (navigator as Navigator & { connection?: { type?: string; saveData?: boolean } }).connection;
  const metered = !!conn?.saveData || conn?.type === "cellular";

  const askPending = useCallback(async () => {
    for (const q of await db.pending.where("chapterId").equals(chapterId).toArray()) {
      await ask(q.question);
      if (q.id !== undefined) await db.pending.delete(q.id);
    }
  }, [ask, chapterId]);

  useEffect(() => {
    if (msgs && app.online && pending.length && !metered && !busy) void askPending();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [app.online, pending.length, !!msgs]);

  const speech = useSpeechRecognition(`${lang}-IN`, (said: string) => setText(said));

  const confirmSend = async () => {
    const m = consentFor;
    if (!m?.question) return;
    const ok = await sendQuestion(ctx, { text: m.question, paragraphIds: m.cites, tutorAnswerShown: !!m.grounded });
    closeSheet(() => setConsentFor(null));
    if (!ok) return app.say(t("flag.no_class"));
    change(m.id, { sent: true });
    app.say(t(app.online ? "ask.sent" : "teacher.waiting"));
  };

  // Answers the teacher added to the chapter for everyone (their ids start with "asked-"), shown without any name.
  const fromClass = data.qa.items.filter((i) => i.id.startsWith("asked-"));
  const sharedItem = fromClass.find((i) => i.id === shared);
  const at = published(app.classes).find((p) => p.row.classCode === data.classCode && p.chapter.chapterId === chapterId);
  const subject = at?.row.index.subject ?? "";
  const teacherName = at?.row.index.teacherName;
  // A wording that names a paragraph by its internal code ("What does p001 say?") is never offered.
  const suggestions = data.qa.items
    .filter((i) => !i.id.startsWith("asked-"))
    .flatMap((i) => i.questions.find((q) => !/(?<![a-z0-9])p\d{3}(?![a-z0-9])/i.test(q)) ?? [])
    .slice(0, 3);
  const classList = (
    <div className="list">
      {fromClass.map((i) => (
        <button key={i.id} type="button" className="item" onClick={() => setShared(i.id)}>
          <Avatar name={teacherName} />
          <span className="grow"><b lang={lang}>{i.questions[0]}</b><small>{t("ask.class_by")}</small></span>
          <Icon name="chevron-right" />
        </button>
      ))}
    </div>
  );
  const textOf = (id?: string) => stripMarkers(data.content.paragraphs.find((p) => p.id === id)?.sentences.map((s) => s[level === "simple" ? "simple" : "standard"]).join(" ") ?? "");
  const lastTutorId = list.filter((m) => m.role === "tutor").slice(-1)[0]?.id;
  const style = MODES.find((m) => m.value === mode) ?? MODES[0];

  const empty = !!msgs && list.length === 0 && !busy;
  const toTeacher = (m: ChatMessage, className: string) => (
    <button type="button" className={className} disabled={m.sent} onClick={() => setConsentFor(m)}>
      <Icon name={m.sent ? "check" : "user"} size={18} /> {t(m.sent ? "ask.sent_short" : "ask.send_teacher")}
    </button>
  );

  const reply = (m: ChatMessage) => {
    if (!m.grounded) {
      return (
        <div className="bubble ai">
          <p>{m.fallback ? m.text : <Markup text={m.text} lang={lang} />}</p>
          {m.fallback && m.cites?.[0] && <blockquote className="quote" lang={lang}>{textOf(m.cites[0])}</blockquote>}
          {!!m.cites?.length && <SourceLine ids={m.cites} lang={lang} />}
          {m.fallback === "offline" && (
            <button
              type="button"
              className="btn tonal"
              disabled={m.saved}
              onClick={async () => {
                await db.pending.add({ chapterId, question: m.question ?? "", createdAt: new Date().toISOString() });
                change(m.id, { saved: true });
                app.say(t("ask.saved_status"));
              }}
            >
              {t(m.saved ? "ask.saved" : "ask.save_later")}
            </button>
          )}
          {m.canEscalate && toTeacher(m, m.fallback === "offline" ? "btn ghost" : "btn tonal")}
        </div>
      );
    }
    return (
      <>
        <div className="answer"><Markup text={m.text} lang={lang} /></div>
        {!!m.cites?.length && <SourceLine ids={m.cites} words={textOf(m.cites[0])} lang={lang} />}
        <div className="chips">
          {!knownSilent(lang) && (
            <button type="button" className="chip" onClick={() => speak(stripMarkers(m.text), lang)}><Icon name="listen" size={18} /> {t("read.listen")}</button>
          )}
          {m.mode !== "check_understanding" && app.online && (
            <button type="button" className="chip" disabled={busy} onClick={() => void ask(m.question ?? "", { use: "check_understanding", shown: t("ask.check_bubble") })}><Icon name="quiz" size={18} /> {t("ask.check_me")}</button>
          )}
          {toTeacher(m, "chip")}
        </div>
        {m.mode === "guided_hints" && m.id === lastTutorId && (
          <button type="button" className="btn tonal" disabled={busy} onClick={() => void ask(m.question ?? "", { use: "new_to_this", shown: t("ask.show_answer_bubble") })}>{t("ask.show_answer")}</button>
        )}
      </>
    );
  };

  return (
    <div className="ask">
      <div className="ask-head">
        <div className="seg" role="group" aria-label={t("ask.who")}>
          <button type="button" className="seg-btn" aria-pressed="true">
            {t("ask.tutor")}
          </button>
          <button type="button" className="seg-btn" aria-pressed="false" onClick={() => ch.openTool("teacher")}>
            {t("ask.my_teacher")}
            {unseen > 0 && <span className="badge warn" aria-label={t("ask.new_replies", { n: unseen })}>{unseen}</span>}
          </button>
        </div>
        {list.length > 0 && (
          <button type="button" className="icon-btn ghost ask-more" onClick={() => setSheet("menu")} aria-label={t("ask.options")}>
            <Icon name="more" />
          </button>
        )}
      </div>

      <div className="ask-body">
        {pending.length > 0 && app.online && metered && (
          <div className="card notice">
            <p>{t("ask.pending_metered", { n: pending.length })}</p>
            <button type="button" className="btn" onClick={() => void askPending()}>
              {t("ask.pending_go")}
            </button>
          </div>
        )}
        {pending.length > 0 && !app.online && <p className="muted small">{t("ask.pending_count", { n: pending.length })}</p>}

        {empty && (
          <div className="ask-hello">
            <Thumb big subject={subject} name={chapterArt(subject, at?.chapter.title ?? data.pack.manifest.title, at ? chapterPlace(at.row.index, chapterId).number - 1 : 0)} />
            <p className="big">{t("ask.empty_title")}</p>
            <p className="muted">{t("ask.empty")}</p>
          </div>
        )}
        <div className="log" role="log" aria-live="polite" aria-label={t("ask.conversation")} ref={logRef}>
          {list.map((m) =>
            m.role === "learner" ? (
              <div key={m.id} className="bubble me">
                <span className="sr-only">{t("ask.you")}: </span>
                {m.quote && <blockquote className="quote" lang={lang}>{m.quote}</blockquote>}
                <p lang={lang}>{m.text}</p>
              </div>
            ) : (
              <div key={m.id} className="said">
                <span className="sr-only">{t("ask.tutor")}: </span>
                {reply(m)}
                {m.id === lastTutorId && m.followUps?.slice(0, 2).map((f) => (
                  <button key={f} type="button" className="sugg" lang={lang} disabled={busy} onClick={() => void ask(f)}>{f}</button>
                ))}
              </div>
            ),
          )}
          {busy && (
            <div className="bubble ai ask-busy" role="status">
              <span className="typing" aria-hidden="true"><i /><i /><i /></span> {t("ask.thinking")}
              <button type="button" className="link-btn" onClick={stop}>{t("ask.stop")}</button>
            </div>
          )}
        </div>

        {empty && !quote && suggestions.length > 0 && (
          <div className="list" role="group" aria-label={t("ask.suggestions")}>
            {suggestions.map((q) => (
              <button key={q} type="button" className="item" onClick={() => void ask(q)}>
                <span className="grow" lang={lang}>{q}</span>
                <Icon name="arrow" />
              </button>
            ))}
          </div>
        )}
        {empty && !quote && fromClass.length > 0 && (
          <section aria-labelledby="ask-class">
            <div className="head"><h2 id="ask-class">{t("ask.class")}</h2></div>
            {classList}
          </section>
        )}
      </div>

      <form
        className="ask-composer"
        onSubmit={(e) => {
          e.preventDefault();
          const words = text.trim();
          if (!words) return app.say(t("ask.write_first"));
          setText("");
          askAboutQuote(words);
        }}
      >
        {quote && (
          <>
            <div className="replybar">
              <span className="grow two" lang={lang}>{quote}</span>
              <button type="button" className="icon-btn ghost" onClick={() => setQuote(null)} aria-label={t("ask.unquote")}>
                <Icon name="close" />
              </button>
            </div>
            <div className="chips">
              {["ask.explain", "ask.example"].map((key) => (
                <button key={key} type="button" className="chip" disabled={busy} onClick={() => askAboutQuote(t(key))}>{t(key)}</button>
              ))}
            </div>
          </>
        )}
        <button type="button" className="chip style-btn" onClick={() => setSheet("style")} aria-haspopup="dialog">
          {t(style.key)} <Icon name="down" size={18} />
        </button>
        {answering && <p className="small">{t("ask.input_answer")}</p>}
        <div className="chat-line">
          <input value={text} maxLength={500} onChange={(e) => setText(e.target.value)} aria-label={answering ? t("ask.input_answer") : t("ask.input")} placeholder={t("ask.placeholder")} autoComplete="off" lang={lang} />
          {speech.supported && (
            <button type="button" className="icon-btn ghost" onClick={speech.listening ? speech.stop : speech.start} aria-pressed={speech.listening} aria-label={t(speech.listening ? "ask.mic_stop" : "ask.mic")}>
              <Icon name="voice" />
            </button>
          )}
          <button type="submit" className="chat-go" disabled={busy} aria-label={t("ask.go")}>
            <Icon name="arrow" />
          </button>
        </div>
        {speech.listening && <p className="muted small">{t(speech.noteKey)}</p>}
        {speech.denied && <p role="alert" className="error-text">{t("voice.denied")}</p>}
        {!app.online && <p className="muted small">{t("ask.hint_offline")}</p>}
      </form>

      {sheet === "style" && (
        <Dialog sheet title={t("ask.mode")} onClose={() => setSheet(null)}>
          <div className="list">
            {MODES.map((m) => (
              <Row key={m.value} title={t(m.key)} sub={t(`${m.key}.note`)} chosen={mode === m.value} onClick={() => { setMode(m.value); closeSheet(() => setSheet(null)); }} />
            ))}
          </div>
        </Dialog>
      )}
      {sheet === "menu" && (
        <Dialog sheet title={t("tab.ask")} onClose={() => setSheet(null)}>
          <div className="list">
            {fromClass.length > 0 && <Row icon="classes" title={t("ask.class")} end={<Icon name="chevron-right" />} onClick={() => setSheet("class")} />}
            <Row
              icon="trash"
              tone={6}
              title={t("ask.clear")}
              sub={t("ask.clear_note")}
              onClick={() => {
                stop();
                setAnswering(false);
                setMsgs([]);
                closeSheet(() => setSheet(null));
              }}
            />
          </div>
        </Dialog>
      )}
      {sheet === "class" && (
        <Dialog sheet title={t("ask.class")} onClose={() => setSheet(null)}>
          {classList}
        </Dialog>
      )}
      {sharedItem && (
        <Dialog sheet title={t("ask.class")} onClose={() => setShared(null)}>
          <p lang={lang}><strong>{sharedItem.questions[0]}</strong></p>
          <blockquote className="quote" lang={lang}>
            <Markup text={sharedItem.answer} lang={lang} />
          </blockquote>
          <p className="muted small">{t("ask.class_note", { name: teacherName || t("subject.your_teacher") })}</p>
        </Dialog>
      )}
      {consentFor && (
        <Dialog sheet title={t("consent.title")} onClose={() => setConsentFor(null)}>
          <blockquote lang={lang} className="quote">{consentFor.question}</blockquote>
          <p className="muted small">{t("consent.body")}</p>
          <button type="button" className="btn" onClick={() => void confirmSend()}>
            {t("consent.send")}
          </button>
          <button type="button" className="btn ghost" onClick={() => closeSheet(() => setConsentFor(null))}>
            {t("consent.cancel")}
          </button>
        </Dialog>
      )}
    </div>
  );
}
