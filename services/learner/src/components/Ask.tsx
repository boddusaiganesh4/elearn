import { useCallback, useEffect, useRef, useState } from "react";
import { db } from "../db/db";
import { buildAskRequest } from "../api/tutor";
import { t } from "../i18n";
import { shortId } from "../lib/shortId";
import { ulid } from "../lib/crypto";
import type { TutorMode } from "../lib/types";
import { useApp } from "../state/app";
import { useChapter } from "../state/chapter";
import { useLive } from "../state/hooks";
import { recordEvent, syncNow } from "../sync/outbox";
import { answerQuestion, type AnswerResult } from "../tutor/answer";
import { noteTutorAsked } from "../tutor/usage";
import { Cites, Markup } from "./Markup";
import { Dialog } from "./Dialog";
import { useSpeechRecognition } from "./voice";

interface Msg {
  id: string;
  role: "learner" | "tutor";
  text: string;
  label?: string;
  cites: string[];
  followUps: string[];
  canEscalate: boolean;
  question?: string;
  tutorAnswerShown: boolean;
  allowSave?: boolean;
  sent?: boolean;
  saved?: boolean;
  markers: boolean;
  hits?: string[];
  /** Tutor mode the message was produced in (tutor messages only). */
  mode?: TutorMode;
  grounded?: boolean;
}

const MODES: { value: TutorMode; key: string }[] = [
  { value: "new_to_this", key: "ask.mode.new" },
  { value: "guided_hints", key: "ask.mode.hints" },
  { value: "exam_revision", key: "ask.mode.exam" },
  { value: "check_understanding", key: "ask.mode.check" },
];

function snippet(data: ReturnType<typeof useChapter>["data"], pid: string, level: "standard" | "simple"): string {
  const p = data.content.paragraphs.find((x) => x.id === pid);
  return p ? p.sentences.map((s) => s[level]).join(" ").replace(/\[\[[a-z0-9-]+\|([^\]]*)\]\]/g, "$1") : "";
}

export function Ask() {
  const ch = useChapter();
  const { data, level } = ch;
  const app = useApp();
  const lang = data.content.targetLanguage;
  const [msgs, setMsgs] = useState<Msg[]>([]);
  const [text, setText] = useState("");
  const [mode, setMode] = useState<TutorMode>("new_to_this");
  const [busy, setBusy] = useState(false);
  /** The tutor asked a recall question (check my understanding): the next message is the learner's answer to it. */
  const [answering, setAnswering] = useState(false);
  const [consentFor, setConsentFor] = useState<Msg | null>(null);
  const logRef = useRef<HTMLDivElement>(null);
  const handledNonce = useRef(0);
  const turns = useRef<{ role: "learner" | "tutor"; text: string }[]>([]);
  const replies = useLive(() => db.replies.toArray(), [], []);
  const pending = useLive(() => db.pending.where("chapterId").equals(data.pack.chapterId).toArray(), [data.pack.chapterId], []);
  const savedLevel = level === "simple" ? "simple" : "standard";
  const ctx = { classCode: data.classCode, chapterId: data.pack.chapterId, chapterVersion: data.pack.version };

  const push = useCallback((m: Omit<Msg, "id">) => setMsgs((prev) => [...prev, { ...m, id: ulid() }]), []);

  const render = useCallback(
    (question: string, r: AnswerResult, mode: TutorMode): void => {
      if (r.kind === "stored") {
        push({ role: "tutor", text: r.item.answer, label: t("ask.from_chapter"), cites: r.item.paragraphIds, followUps: [], canEscalate: false, question, tutorAnswerShown: true, markers: true, grounded: true });
        turns.current.push({ role: "tutor", text: r.item.answer.replace(/\[\[[a-z0-9-]+\|([^\]]*)\]\]/g, "$1") });
      } else if (r.kind === "tutor") {
        const { response } = r;
        void db.answers.put({ answerId: response.answerId, chapterId: data.pack.chapterId, question, response, createdAt: new Date().toISOString() });
        push({
          role: "tutor",
          text: response.answer,
          label: response.grounded ? t("ask.answered_from") : undefined,
          cites: response.paragraphIds,
          followUps: response.followUps ?? [],
          canEscalate: response.canEscalate,
          question,
          tutorAnswerShown: response.grounded,
          markers: true,
          mode,
          grounded: response.grounded,
        });
        turns.current.push({ role: "tutor", text: response.answer.replace(/\[\[[a-z0-9-]+\|([^\]]*)\]\]/g, "$1") });
      } else {
        const message = r.reason === "offline" ? t("ask.offline_nohit") : r.reason === "busy" ? t("ask.busy") : t("ask.resting");
        push({
          role: "tutor",
          text: message,
          cites: r.paragraphIds,
          hits: r.paragraphIds,
          followUps: [],
          canEscalate: true,
          question,
          tutorAnswerShown: false,
          allowSave: r.reason === "offline",
          markers: false,
        });
      }
    },
    [push, data.pack.chapterId],
  );

  /** Asks the tutor. `use` overrides the chosen mode for one turn; `shown` is what the learner's bubble says. */
  const ask = useCallback(
    async (raw: string, use?: TutorMode, shown?: string) => {
      const question = raw.trim().slice(0, 500);
      if (!question || busy) return;
      const turnMode = use ?? (answering ? "check_understanding" : mode);
      setBusy(true);
      setAnswering(false);
      push({ role: "learner", text: shown ?? question, cites: [], followUps: [], canEscalate: false, tutorAnswerShown: false, markers: false });
      const request = buildAskRequest({ ...ctx, question, mode: turnMode, level, turns: turns.current });
      turns.current.push({ role: "learner", text: question });
      noteTutorAsked(data.pack.chapterId);
      try {
        const result = await answerQuestion({ question, index: data.index, online: navigator.onLine, request });
        render(question, result, turnMode);
        // A recall question from the tutor waits for the learner's answer (not after the tutor's verdict on one).
        if (turnMode === "check_understanding" && !answering && result.kind === "tutor" && result.response.grounded) setAnswering(true);
      } finally {
        setBusy(false);
      }
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [busy, mode, answering, level, data.index, render, push, data.pack.version],
  );

  useEffect(() => {
    if (ch.pendingQuestion && ch.pendingQuestion.nonce !== handledNonce.current) {
      handledNonce.current = ch.pendingQuestion.nonce;
      void ask(ch.pendingQuestion.text);
    }
  }, [ch.pendingQuestion, ask]);

  useEffect(() => {
    logRef.current?.scrollTo?.({ top: logRef.current.scrollHeight });
  }, [msgs.length]);

  const conn = (navigator as Navigator & { connection?: { type?: string; saveData?: boolean } }).connection;
  const metered = !!conn?.saveData || conn?.type === "cellular";

  const askPending = useCallback(async () => {
    for (const q of await db.pending.where("chapterId").equals(data.pack.chapterId).toArray()) {
      await ask(q.question);
      if (q.id !== undefined) await db.pending.delete(q.id);
    }
  }, [ask, data.pack.chapterId]);

  useEffect(() => {
    if (app.online && pending.length && !metered && !busy) void askPending();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [app.online, pending.length]);

  const speech = useSpeechRecognition(lang === "hi" ? "hi-IN" : "en-IN", (said: string) => setText(said));

  const confirmSend = async () => {
    if (!consentFor?.question) return;
    await recordEvent(
      "question_escalated",
      { questionText: consentFor.question, consent: true, tutorAnswerShown: consentFor.tutorAnswerShown, ...(consentFor.cites.length ? { paragraphIds: consentFor.cites } : {}) },
      ctx,
    );
    setMsgs((prev) => prev.map((m) => (m.id === consentFor.id ? { ...m, sent: true } : m)));
    setConsentFor(null);
    app.say(t("ask.sent"));
    void syncNow(data.classCode);
  };

  const suggestions = [
    ...data.qa.items.slice(0, 3).map((i) => i.questions[0]),
    ...(msgs.filter((m) => m.followUps.length).slice(-1)[0]?.followUps ?? []),
  ].filter(Boolean);

  const lastTutorId = msgs.filter((m) => m.role === "tutor").slice(-1)[0]?.id;

  const markSeen = async () => {
    await db.replies.toCollection().modify({ seen: true });
  };
  useEffect(() => {
    if (replies.some((r) => !r.seen)) void markSeen();
  }, [replies]);

  return (
    <div className="ask">
      <details className="card summary-card" open>
        <summary>{t("ask.summary")}</summary>
        <p>
          <Markup text={data.study.summary.text} lang={lang} />
        </p>
        <Cites ids={data.study.summary.paragraphIds} />
      </details>

      {replies.length > 0 && (
        <section className="card" aria-label={t("ask.replies")}>
          <h3>{t("ask.replies")}</h3>
          {replies.map((r) => (
            <p key={r.eventId} lang={lang} className="reply">
              <span className="badge ok">{t("ask.teacher_says")}</span> {r.text}
            </p>
          ))}
        </section>
      )}

      <div className="chips" role="group" aria-label={t("ask.suggestions")}>
        {suggestions.map((q) => (
          <button key={q} type="button" className="chip" lang={lang} onClick={() => void ask(q)}>
            {shortId(q)}
          </button>
        ))}
      </div>

      <label className="inline-field">
        <span>{t("ask.mode")}</span>
        <select value={mode} onChange={(e) => setMode(e.target.value as TutorMode)}>
          {MODES.map((m) => (
            <option key={m.value} value={m.value}>
              {t(m.key)}
            </option>
          ))}
        </select>
      </label>

      {pending.length > 0 && app.online && metered && (
        <div className="card notice">
          <p>{t("ask.pending_metered", { n: pending.length })}</p>
          <button type="button" className="btn" onClick={() => void askPending()}>
            {t("ask.pending_go")}
          </button>
        </div>
      )}
      {pending.length > 0 && !app.online && <p className="muted small">{t("ask.pending_count", { n: pending.length })}</p>}

      <div className="log" role="log" aria-live="polite" aria-label={t("ask.conversation")} ref={logRef}>
        {msgs.length === 0 && <p className="muted">{t("ask.empty")}</p>}
        {msgs.map((m) => (
          <div key={m.id} className={`msg ${m.role}`}>
            <p className="msg-who">{m.role === "learner" ? t("ask.you") : t("ask.tutor")}</p>
            <p lang={m.role === "learner" || !m.markers ? (m.markers ? lang : undefined) : lang} className="msg-text">
              {m.markers ? <Markup text={m.text} lang={lang} /> : m.text}
            </p>
            {m.hits && m.hits.length > 0 && (
              <ul className="hits">
                {m.hits.map((pid) => (
                  <li key={pid}>
                    <Cites ids={[pid]} />
                    <span lang={lang}>{snippet(data, pid, savedLevel).slice(0, 140)}</span>
                  </li>
                ))}
              </ul>
            )}
            {m.role === "tutor" && !m.hits && m.cites.length > 0 && <Cites ids={m.cites} />}
            {m.label && <p className="msg-foot">{m.label}</p>}
            {m.followUps.length > 0 && (
              <div className="chips">
                {m.followUps.map((f) => (
                  <button key={f} type="button" className="chip" lang={lang} onClick={() => void ask(f)}>
                    {f}
                  </button>
                ))}
              </div>
            )}
            {m.role === "tutor" && m.question && m.grounded && m.id === lastTutorId && (
              <div className="msg-actions">
                {m.mode === "guided_hints" && (
                  <button type="button" className="btn ghost" disabled={busy} onClick={() => void ask(m.question ?? "", "new_to_this", t("ask.show_answer_bubble"))}>
                    {t("ask.show_answer")}
                  </button>
                )}
                {m.mode !== "check_understanding" && app.online && (
                  <button type="button" className="btn ghost" disabled={busy} onClick={() => void ask(m.question ?? "", "check_understanding", t("ask.check_bubble"))}>
                    {t("ask.check_me")}
                  </button>
                )}
              </div>
            )}
            {m.role === "tutor" && m.question && (
              <div className="msg-actions">
                {m.allowSave && (
                  <button
                    type="button"
                    className="btn ghost"
                    disabled={m.saved}
                    onClick={async () => {
                      await db.pending.add({ chapterId: data.pack.chapterId, question: m.question ?? "", createdAt: new Date().toISOString() });
                      setMsgs((prev) => prev.map((x) => (x.id === m.id ? { ...x, saved: true } : x)));
                      app.say(t("ask.saved_status"));
                    }}
                  >
                    {m.saved ? t("ask.saved") : t("ask.save_later")}
                  </button>
                )}
                {m.canEscalate && (
                  <button type="button" className="btn ghost" disabled={m.sent} onClick={() => setConsentFor(m)}>
                    {m.sent ? t("ask.sent_short") : t("ask.send_teacher")}
                  </button>
                )}
              </div>
            )}
          </div>
        ))}
        {busy && <p className="muted" role="status">{t("ask.thinking")}</p>}
      </div>

      <form
        className="ask-form"
        onSubmit={(e) => {
          e.preventDefault();
          const q = text;
          setText("");
          void ask(q);
        }}
      >
        <label htmlFor="ask-input">{answering ? t("ask.input_answer") : t("ask.input")}</label>
        <div className="ask-row">
          <input id="ask-input" value={text} maxLength={500} onChange={(e) => setText(e.target.value)} autoComplete="off" lang={lang} />
          {speech.supported && (
            <button type="button" className="btn ghost" onClick={speech.listening ? speech.stop : speech.start} aria-pressed={speech.listening}>
              {speech.listening ? t("ask.mic_stop") : t("ask.mic")}
            </button>
          )}
          <button type="submit" className="btn" disabled={busy || !text.trim()}>
            {t("ask.go")}
          </button>
        </div>
        {speech.supported && <p className="muted small">{t("ask.mic_note")}</p>}
        <p className="muted small">{app.online ? t("ask.hint_online") : t("ask.hint_offline")}</p>
      </form>

      {consentFor && (
        <Dialog title={t("consent.title")} onClose={() => setConsentFor(null)}>
          <p>{t("consent.body")}</p>
          <blockquote lang={lang} className="quote">{consentFor.question}</blockquote>
          <div className="dialog-actions">
            <button type="button" className="btn" onClick={() => void confirmSend()}>
              {t("consent.send")}
            </button>
            <button type="button" className="btn ghost" onClick={() => setConsentFor(null)}>
              {t("consent.cancel")}
            </button>
          </div>
        </Dialog>
      )}
    </div>
  );
}
