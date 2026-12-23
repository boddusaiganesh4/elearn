import { useEffect, useMemo, useRef, useState } from "react";
import { nextSpeed, PlayerIcon, speak, useAudio } from "../../audio/AudioProvider";
import { buildQueue } from "../../audio/queue";
import { buildAskRequest } from "../../api/tutor";
import { t } from "../../i18n";
import { stopSpeaking } from "../../lib/tts";
import { recordEvent, syncNow } from "../../sync/outbox";
import { answerQuestion } from "../../tutor/answer";
import { stripMarkers } from "../../tutor/search";
import { useChapter } from "../../state/chapter";
import { useKnownSilent } from "../../state/hooks";
import { Icon } from "../Icon";
import { useSpeechRecognition } from "../voice";

/**
 * Listen mode (plan phase 6, UI §6.7): the sentence being read in large letters, three big buttons, and asking or
 * answering by voice. No reading is needed. Voice never leaves the phone's own speech service.
 */
export default function ListenMode() {
  const { data, level, recordQuizResult } = useChapter();
  const audio = useAudio();
  const lang = data.content.targetLanguage;
  const bcp = lang === "hi" ? "hi-IN" : "en-IN";
  const chapterId = data.pack.chapterId;
  const queue = useMemo(() => buildQueue(data, level), [data, level]);
  const [at, setAt] = useState(0);
  const [status, setStatus] = useState("");
  const [typed, setTyped] = useState("");
  const [typing, setTyping] = useState(false);
  const [qi, setQi] = useState<number | null>(null);
  const tries = useRef(0);
  const quiz = data.study.quiz;
  const ctx = { classCode: data.classCode, chapterId, chapterVersion: data.pack.version };

  /** The sentence the player is on, when it is reading this chapter. */
  const playingAt = audio.active && audio.current?.chapterId === chapterId ? queue.findIndex((x) => x.sentenceId === audio.current?.sentenceId) : -1;
  const i = playingAt >= 0 ? playingAt : at;
  useEffect(() => {
    if (playingAt >= 0) setAt(playingAt);
  }, [playingAt]);
  const playing = playingAt >= 0 && audio.playing;
  const noVoice = useKnownSilent(lang);
  const silent = !(data.pack.audioReady && data.audio) && noVoice;

  // Something this screen is reading aloud (a quiz question, an answer) stops when the screen is left.
  const speaking = useRef(false);
  speaking.current = !audio.active;
  useEffect(() => () => void (speaking.current && stopSpeaking()), []);

  const step = (to: number) => {
    setAt(to);
    setStatus("");
    if (!silent) audio.play(queue, to);
  };

  const say = (text: string) => {
    audio.stop(); // the chapter's own voice would carry on over this one
    setStatus(stripMarkers(text));
    if (!speak(text, lang, audio.speed)) setStatus(`${stripMarkers(text)} (${t("audio.none")})`);
  };

  const ask = async (question: string) => {
    setStatus(t("voice.thinking"));
    const request = buildAskRequest({ ...ctx, question, mode: "new_to_this", level, turns: [], english: data.language === "en" });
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

  const toggleQuiz = () => {
    if (qi !== null) {
      stopSpeaking();
      setQi(null);
      setStatus("");
      return;
    }
    tries.current = 0;
    setQi(0);
    const q = quiz[0];
    // The question is on the screen already, so only what to do next is written under it.
    audio.stop();
    const read = speak(`${q.stem} ${q.options.map((o) => `${o.id}. ${o.text}`).join(". ")}. ${t("voice.say_abc")}`, lang, audio.speed);
    setStatus(t(read ? "voice.say_abc" : "audio.none"));
  };

  const q = qi === null ? null : quiz[qi];

  return (
    <div className="listen-page">
      <div className="listen-body">
        {q ? (
          <>
            <div className="listen-line quiz" lang={lang}>
              <p>{stripMarkers(q.stem)}</p>
              <ul>
                {q.options.map((o) => (
                  <li key={o.id}>{o.id.toUpperCase()}. {stripMarkers(o.text)}</li>
                ))}
              </ul>
            </div>
            <div className="listen-controls" role="group" aria-label={t("voice.choose")}>
              {q.options.map((o) => (
                <button key={o.id} type="button" className="round-btn" onClick={() => choose(o.id)}>{o.id.toUpperCase()}</button>
              ))}
            </div>
          </>
        ) : (
          <>
            <p className="listen-line" lang={lang}>{queue[i] ? stripMarkers(queue[i].text) : ""}</p>
            <div className="listen-controls">
              <button type="button" className="round-btn" onClick={() => step(i - 1)} disabled={i <= 0} aria-label={t("voice.back")}>
                <PlayerIcon name="prev" />
              </button>
              {!silent && (
                <button type="button" className="round-btn play" onClick={() => (playing ? audio.toggle() : audio.play(queue, i))} aria-label={t(playing ? "player.pause" : "player.play")}>
                  <PlayerIcon name={playing ? "pause" : "play"} />
                </button>
              )}
              <button type="button" className="round-btn" onClick={() => step(i + 1)} disabled={i + 1 >= queue.length} aria-label={t("voice.next")}>
                <PlayerIcon name="next" />
              </button>
            </div>
            <p className="listen-pos muted">
              {t("player.pos", { n: i + 1, total: queue.length })}
              {!silent && (
                <button type="button" className="speed-btn" onClick={() => audio.setSpeed(nextSpeed(audio.speed))} aria-label={`${t("player.speed")} ${audio.speed}×`}>
                  {audio.speed}×
                </button>
              )}
            </p>
            {silent && <p className="muted">{t("voice.silent")}</p>}
            {playingAt >= 0 && audio.mode === "none" && audio.note && <p className="muted" role="status">{audio.note}</p>}
          </>
        )}
        <p role="status" className="voice-status" lang={lang}>{status}</p>
      </div>

      <div className="listen-foot">
        <div className="listen-two">
          {mic.supported && (
            <button type="button" className="btn tonal" onClick={() => { if (mic.listening) mic.stop(); else { audio.stop(); mic.start(); } }} aria-pressed={mic.listening}>
              <Icon name="voice" size={20} /> {mic.listening ? t("ask.mic_stop") : t("voice.ask")}
            </button>
          )}
          <button type="button" className="btn tonal" onClick={toggleQuiz} disabled={!quiz.length}>
            <Icon name="quiz" size={20} /> {t(qi === null ? "voice.quiz" : "voice.quiz_stop")}
          </button>
        </div>
        {mic.denied && <p role="alert" className="error-text">{t("voice.denied")}</p>}
        {mic.supported ? <p className="muted small">{t(mic.noteKey)}</p> : <p className="muted small">{t("voice.no_mic")}</p>}
        {mic.supported && !typing ? (
          <button type="button" className="link-btn" onClick={() => setTyping(true)}>{t("voice.type")}</button>
        ) : (
          <form
            className="ask-row"
            onSubmit={(e) => {
              e.preventDefault();
              const question = typed;
              setTyped("");
              void ask(question);
            }}
          >
            <label htmlFor="voice-typed" className="sr-only">{t("ask.input")}</label>
            <input id="voice-typed" value={typed} onChange={(e) => setTyped(e.target.value)} maxLength={500} lang={lang} placeholder={t("ask.input")} />
            <button type="submit" className="btn" disabled={!typed.trim()}>{t("ask.go")}</button>
          </form>
        )}
      </div>
    </div>
  );
}
