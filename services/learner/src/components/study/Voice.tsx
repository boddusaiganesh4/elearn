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
import { closeSheet, Dialog } from "../Dialog";
import { Icon } from "../Icon";
import { PracticeFrame } from "../PracticeFrame";
import { useSpeechRecognition } from "../voice";

/**
 * Listen mode (plan phase 6, UI §6.7): the sentence being read in large letters, three big buttons, and asking or
 * answering by voice. No reading is needed. Voice never leaves the phone's own speech service.
 */
export default function ListenMode() {
  const { data, level, recordQuizResult, closeTool } = useChapter();
  const audio = useAudio();
  const lang = data.content.targetLanguage;
  const bcp = lang === "hi" ? "hi-IN" : "en-IN";
  const chapterId = data.pack.chapterId;
  const queue = useMemo(() => buildQueue(data, level), [data, level]);
  const [at, setAt] = useState(0);
  const [status, setStatus] = useState("");
  const [typed, setTyped] = useState("");
  const [typing, setTyping] = useState(false);
  /** The panel for speaking a question, and what the phone heard. */
  const [asking, setAsking] = useState(false);
  const [heard, setHeard] = useState("");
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
    if (qi !== null && /^[a-e]$/.test(letter)) closeSheet(() => setAsking(false), () => choose(letter));
    else setHeard(said);
  });

  const openAsk = () => {
    audio.stop();
    setHeard("");
    setTyping(!mic.supported);
    setAsking(true);
    mic.start();
  };
  const send = (question: string) => {
    mic.stop();
    closeSheet(() => setAsking(false), () => void ask(question));
  };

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
    <PracticeFrame
      title={t("tile.voice")}
      chapterId={chapterId}
      onClose={closeTool}
      foot={
        <div className="pair">
          <button type="button" className="btn on-sea" onClick={openAsk} aria-haspopup="dialog"><Icon name={mic.supported ? "voice" : "pen"} /> {t(mic.supported ? "voice.ask" : "ask.input")}</button>
          <button type="button" className="btn on-sea" onClick={toggleQuiz} disabled={!quiz.length}><Icon name="quiz" /> {t(qi === null ? "voice.quiz" : "voice.quiz_stop")}</button>
        </div>
      }
    >
      {q ? (
        <>
          <div className="listen-line is-quiz" lang={lang}>
            <div>
              <p>{stripMarkers(q.stem)}</p>
              {q.options.map((o) => <p key={o.id}>{o.id.toUpperCase()}. {stripMarkers(o.text)}</p>)}
            </div>
          </div>
          <div className="player-controls" role="group" aria-label={t("voice.choose")}>
            {q.options.map((o) => (
              <button key={o.id} type="button" className="play-btn side" onClick={() => choose(o.id)}><b>{o.id.toUpperCase()}</b></button>
            ))}
          </div>
        </>
      ) : (
        <>
          <p className="listen-line" lang={lang}>{queue[i] ? stripMarkers(queue[i].text) : ""}</p>
          <div className="player-controls">
            <button type="button" className="play-btn side" onClick={() => step(i - 1)} disabled={i <= 0} aria-label={t("voice.back")}>
              <PlayerIcon name="prev" />
            </button>
            {!silent && (
              <button type="button" className={`play-btn big${playing ? " on" : ""}`} onClick={() => (playing ? audio.toggle() : audio.play(queue, i))} aria-label={t(playing ? "player.pause" : "player.play")}>
                <PlayerIcon name={playing ? "pause" : "play"} />
              </button>
            )}
            <button type="button" className="play-btn side" onClick={() => step(i + 1)} disabled={i + 1 >= queue.length} aria-label={t("voice.next")}>
              <PlayerIcon name="next" />
            </button>
          </div>
          <p className="practice-note">
            {t("player.pos", { n: i + 1, total: queue.length })}
            {!silent && (
              <button type="button" className="speed-btn" onClick={() => audio.setSpeed(nextSpeed(audio.speed))} aria-label={`${t("player.speed")} ${audio.speed}×`}>
                {audio.speed}×
              </button>
            )}
          </p>
          {silent && <p className="practice-note">{t("voice.silent")}</p>}
          {playingAt >= 0 && audio.mode === "none" && audio.note && <p className="practice-note" role="status">{audio.note}</p>}
        </>
      )}
      <p role="status" className="listen-answer" lang={lang}>{status}</p>

      {asking && (
        <Dialog sheet title={t(mic.supported ? "voice.ask" : "ask.input")} onClose={() => { mic.stop(); setAsking(false); }}>
          {typing ? (
            <form className="ask-row" onSubmit={(e) => { e.preventDefault(); if (typed.trim()) { setTyped(""); send(typed); } }}>
              <input aria-label={t("ask.input")} autoFocus value={typed} onChange={(e) => setTyped(e.target.value)} maxLength={500} lang={lang} placeholder={t("ask.input")} />
              <button type="submit" className="btn" disabled={!typed.trim()}>{t("ask.go")}</button>
            </form>
          ) : (
            <div className="score" role="status">
              <span className="read-tick" data-on={mic.listening || undefined}><Icon name="voice" size={44} /></span>
              <p className="score-title" lang={heard ? lang : undefined}>{heard ? `“${heard}”` : t(mic.listening ? "voice.listening" : qi === null ? "voice.speak" : "voice.say_abc")}</p>
            </div>
          )}
          {mic.denied && <p role="alert" className="error-text">{t("voice.denied")}</p>}
          <p className="practice-note">{t(mic.supported ? mic.noteKey : "voice.no_mic")}</p>
          {!typing && (
            <>
              {heard && !mic.listening && <button type="button" className="btn" onClick={() => send(heard)}>{t("voice.ask_this")}</button>}
              <button type="button" className={heard ? "btn ghost" : "btn"} onClick={mic.listening ? mic.stop : mic.start}>{t(mic.listening ? "ask.mic_stop" : heard ? "voice.again" : "ask.mic")}</button>
              <button type="button" className="link-btn" onClick={() => { mic.stop(); setTyping(true); }}>{t("voice.type")}</button>
            </>
          )}
        </Dialog>
      )}
    </PracticeFrame>
  );
}
