import { useMemo, useRef, useState } from "react";
import { t } from "../../i18n";
import type { QuizItem } from "../../lib/types";
import { recordEvent, syncNow } from "../../sync/outbox";
import { useChapter } from "../../state/chapter";
import { useApp } from "../../state/app";
import { rateItem } from "../../state/reviews";
import { quizEase } from "../../lib/srs";
import { Cites } from "../Markup";
import { tutorUsedSince } from "../../tutor/usage";

interface QState {
  selected: string | null;
  attempts: number;
  hintShown: boolean;
  feedback: string | null;
  revealed: string | null;
  done: boolean;
  correct: boolean;
}

const fresh = (): QState => ({ selected: null, attempts: 0, hintShown: false, feedback: null, revealed: null, done: false, correct: false });

/** An easier item (difficulty easy) that cites a paragraph shared with the missed one. */
export function easierFollowUp(quiz: QuizItem[], current: number): number {
  const q = quiz[current];
  return quiz.findIndex((o, idx) => idx !== current && o.difficulty === "easy" && o.paragraphIds.some((p) => q.paragraphIds.includes(p)));
}

export default function Quiz() {
  const { data, openParagraph, recordQuizResult } = useChapter();
  const app = useApp();
  /** Questions already scheduled in this session: FSRS sees each question's first outcome only (plan 6.1). */
  const rated = useRef(new Set<string>());
  const quiz = data.study.quiz;
  const lang = data.content.targetLanguage;
  const [i, setI] = useState(0);
  const [s, setS] = useState<QState>(fresh);
  const [scores, setScores] = useState<Record<string, boolean>>({});
  const [finished, setFinished] = useState(false);
  const started = useRef(Date.now());
  const hintsUsed = useRef(0);
  const q = quiz[i];
  const ctx = { classCode: data.classCode, chapterId: data.pack.chapterId, chapterVersion: data.pack.version };
  const easier = useMemo(() => (s.attempts >= 2 && !s.correct ? easierFollowUp(quiz, i) : -1), [s.attempts, s.correct, quiz, i]);

  if (!quiz.length) return <p className="muted">{t("quiz.none")}</p>;

  const goTo = (n: number) => {
    setI(n);
    setS(fresh());
    started.current = Date.now();
    hintsUsed.current = 0;
  };

  const check = async () => {
    if (!s.selected) return;
    // The right answer is read from the stored JSON only now, never kept in the DOM.
    const correct = s.selected === q.correctOptionId;
    void recordEvent("quiz_attempted", { quizId: q.id, selectedOptionId: s.selected, correct, hintsUsed: hintsUsed.current, timeMs: Date.now() - started.current, tutorUsedFirst: tutorUsedSince(ctx.chapterId, started.current) }, ctx);
    recordQuizResult(q.id, correct);
    void syncNow(data.classCode);
    const attempts = s.attempts + 1;
    if ((correct || attempts >= 2) && !rated.current.has(q.id)) {
      rated.current.add(q.id);
      void rateItem(data.pack.chapterId, "quiz", q.id, quizEase(correct, attempts, hintsUsed.current), { short: !!app.profile.prefs.srsShort });
    }
    if (correct) {
      setScores((x) => ({ ...x, [q.id]: x[q.id] ?? attempts === 1 }));
      setS({ ...s, attempts, done: true, correct: true, revealed: q.correctOptionId, feedback: q.explanation });
      return;
    }
    const picked = q.options.find((o) => o.id === s.selected);
    const note = picked?.ifChosen ?? t("quiz.not_quite");
    setScores((x) => ({ ...x, [q.id]: x[q.id] ?? false }));
    if (attempts >= 2) setS({ ...s, attempts, done: true, revealed: q.correctOptionId, feedback: `${note} ${q.explanation}` });
    else setS({ ...s, attempts, feedback: note });
  };

  const retry = () => setS((x) => ({ ...x, selected: null, feedback: null }));
  const lastQuestion = i === quiz.length - 1;

  if (finished) {
    const right = Object.values(scores).filter(Boolean).length;
    return (
      <div className="card">
        <h3>{t("quiz.finished")}</h3>
        <p role="status">{t("quiz.score", { right, total: quiz.length })}</p>
        <button type="button" className="btn" onClick={() => { setScores({}); setFinished(false); goTo(0); }}>
          {t("quiz.again")}
        </button>
      </div>
    );
  }

  const wrongNow = s.feedback !== null && !s.done;
  return (
    <div className="quiz">
      <p className="muted small">{t("quiz.progress", { n: i + 1, total: quiz.length })}</p>
      <fieldset className="card" disabled={s.done}>
        <legend lang={lang}>{q.stem}</legend>
        {q.options.map((o) => (
          <label key={o.id} className={`option ${s.revealed === o.id ? "is-correct" : ""}`}>
            <input type="radio" name={`q-${q.id}`} value={o.id} checked={s.selected === o.id} onChange={() => setS((x) => ({ ...x, selected: o.id }))} />
            <span lang={lang}>{o.text}</span>
            {s.revealed === o.id && <strong className="tag ok"> ✓ {t("quiz.correct_option")}</strong>}
            {s.done && s.selected === o.id && s.revealed !== o.id && <span className="tag warn"> ✗ {t("quiz.your_choice")}</span>}
          </label>
        ))}
      </fieldset>
      {s.hintShown && (
        <p className="hint" lang={lang} role="note">
          <strong>{t("quiz.hint")}: </strong>
          {q.hint}
        </p>
      )}
      <div className="row" role="group" aria-label={t("quiz.actions")}>
        {!s.done && !wrongNow && (
          <>
            <button type="button" className="btn" disabled={!s.selected} onClick={() => void check()}>
              {t("quiz.check")}
            </button>
            <button
              type="button"
              className="btn ghost"
              disabled={s.hintShown}
              onClick={() => {
                hintsUsed.current += 1;
                setS((x) => ({ ...x, hintShown: true }));
              }}
            >
              {t("quiz.hint_btn")}
            </button>
          </>
        )}
        {wrongNow && (
          <button type="button" className="btn" onClick={retry}>
            {t("quiz.try_again")}
          </button>
        )}
      </div>
      {s.feedback && (
        <div className={`card feedback ${s.correct ? "good" : "bad"}`} role="status" lang={lang}>
          <p>
            <strong>{s.correct ? `✓ ${t("quiz.right")}` : `✗ ${t("quiz.wrong")}`}</strong>
          </p>
          <p>{s.feedback}</p>
          <p className="row">
            <button type="button" className="link-btn" onClick={() => openParagraph(q.paragraphIds[0])}>
              {t("quiz.look_here")}
            </button>
            <Cites ids={q.paragraphIds} />
          </p>
        </div>
      )}
      {easier >= 0 && (
        <button type="button" className="btn ghost" onClick={() => goTo(easier)}>
          {t("quiz.easier")}
        </button>
      )}
      {s.done && (
        <button type="button" className="btn" onClick={() => (lastQuestion ? setFinished(true) : goTo(i + 1))}>
          {lastQuestion ? t("quiz.see_score") : t("quiz.next")}
        </button>
      )}
    </div>
  );
}
