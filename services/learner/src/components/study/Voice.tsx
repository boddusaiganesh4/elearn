import { useRef, useState } from "react";
import { speak, useAudio } from "../../audio/AudioProvider";
import { buildQueue } from "../../audio/queue";
import { buildAskRequest } from "../../api/tutor";
import { t } from "../../i18n";
import { recordEvent, syncNow } from "../../sync/outbox";
import { answerQuestion } from "../../tutor/answer";
import { stripMarkers } from "../../tutor/search";
import { useChapter } from "../../state/chapter";
import { useSpeechRecognition } from "../voice";

/** Voice-only mode: big buttons, no reading needed. Voice never leaves the browser. */
export default function VoiceOnly() {
  const { data, level, recordQuizResult } = useChapter();
  const audio = useAudio();
  const lang = data.content.targetLanguage;
  const bcp = lang === "hi" ? "hi-IN" : "en-IN";
  const [status, setStatus] = useState("");
  const [typed, setTyped] = useState("");
  const [qi, setQi] = useState<number | null>(null);
  const tries = useRef(0);
  const quiz = data.study.quiz;
  const ctx = { classCode: data.classCode, chapterId: data.pack.chapterId, chapterVersion: data.pack.version };

  const say = (text: string) => {
    setStatus(stripMarkers(text));
    if (!speak(text, lang, audio.speed)) setStatus(`${stripMarkers(text)} (${t("audio.none")})`);
  };

  const ask = async (question: string) => {
    setStatus(t("voice.thinking"));
    const request = buildAskRequest({ ...ctx, question, mode: "new_to_this", level, turns: [] });
    const r = await answerQuestion({ question, index: data.index, online: navigator.onLine, request });
    if (r.kind === "stored") say(r.item.answer);
    else if (r.kind === "tutor") say(r.response.answer);
    else say(t("ask.offline_nohit"));
  };

  const choose = (letter: string) => {
    if (qi === null) return;
    const q = quiz[qi];
    const correct = letter === q.correctOptionId;
    void recordEvent("quiz_attempted", { quizId: q.id, selectedOptionId: letter, correct, hintsUsed: 0 }, ctx);
    recordQuizResult(q.id, correct);
    void syncNow(data.classCode);
    tries.current += 1;
    if (correct || tries.current >= 2) {
      say(`${correct ? t("quiz.right") : t("quiz.wrong")} ${q.explanation}`);
      tries.current = 0;
      setQi(qi + 1 < quiz.length ? qi + 1 : null);
    } else say(q.options.find((o) => o.id === letter)?.ifChosen ?? t("quiz.not_quite"));
  };

  const mic = useSpeechRecognition(bcp, (said) => {
    const letter = said.trim().toLowerCase().replace(/[^a-e]/g, "");
    if (qi !== null && /^[a-e]$/.test(letter)) choose(letter);
    else void ask(said);
  });

  const readQuiz = () => {
    if (!quiz.length) return;
    tries.current = 0;
    setQi(0);
    const q = quiz[0];
    say(`${q.stem}. ${q.options.map((o) => `${o.id}. ${o.text}`).join(". ")}. ${t("voice.say_abc")}`);
  };

  const play = () => {
    if (!audio.active) audio.play(buildQueue(data, level));
    else audio.toggle();
  };

  return (
    <div className="voice">
      <p className="muted">{t("voice.intro")}</p>
      <div className="voice-grid">
        <button type="button" className="big-btn" onClick={play}>
          {audio.active && audio.playing ? t("player.pause") : t("player.play")}
        </button>
        <button type="button" className="big-btn" onClick={audio.prev} disabled={!audio.active}>
          {t("voice.back")}
        </button>
        <button type="button" className="big-btn" onClick={audio.next} disabled={!audio.active}>
          {t("voice.next")}
        </button>
        <button type="button" className="big-btn" onClick={mic.listening ? mic.stop : mic.start} disabled={!mic.supported} aria-pressed={mic.listening}>
          {mic.listening ? t("ask.mic_stop") : t("voice.ask")}
        </button>
      </div>
      {!mic.supported && <p className="muted small">{t("voice.no_mic")}</p>}
      {mic.denied && <p role="alert" className="error-text">{t("voice.denied")}</p>}
      {mic.supported && <p className="muted small">{t(mic.noteKey)}</p>}
      <form
        className="ask-row"
        onSubmit={(e) => {
          e.preventDefault();
          const q = typed;
          setTyped("");
          void ask(q);
        }}
      >
        <label htmlFor="voice-typed" className="sr-only">{t("ask.input")}</label>
        <input id="voice-typed" value={typed} onChange={(e) => setTyped(e.target.value)} maxLength={500} lang={lang} placeholder={t("ask.input")} />
        <button type="submit" className="btn" disabled={!typed.trim()}>{t("ask.go")}</button>
      </form>
      <div className="card">
        <h3>{t("voice.quiz")}</h3>
        <button type="button" className="btn" onClick={readQuiz} disabled={!quiz.length}>
          {t("voice.quiz_start")}
        </button>
        {qi !== null && (
          <div className="row" role="group" aria-label={t("voice.choose")}>
            {quiz[qi].options.map((o) => (
              <button key={o.id} type="button" className="big-btn small-big" onClick={() => choose(o.id)}>
                {o.id}
              </button>
            ))}
          </div>
        )}
      </div>
      <p role="status" className="voice-status" lang={lang}>{status}</p>
    </div>
  );
}
