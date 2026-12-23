import { useEffect, useMemo, useRef, useState } from "react";
import { getProgress, updateProgress } from "../../db/db";
import { Dialog } from "../Dialog";
import { fromLabel } from "../pages";
import { PracticeFrame } from "../PracticeFrame";
import { SourceText } from "../SourcePeek";
import { t } from "../../i18n";
import type { QuizItem } from "../../lib/types";
import { recordEvent, syncNow } from "../../sync/outbox";
import { useChapter } from "../../state/chapter";
import { useApp } from "../../state/app";
import { rateItem } from "../../state/reviews";
import { quizEase } from "../../lib/srs";
import { tutorUsedSince } from "../../tutor/usage";
import { buzz, NavRow, Options, PrevButton, Result } from "./practice";

interface QState {
  selected: string | null;
  attempts: number;
  hintShown: boolean;
  phase: "answer" | "wrong" | "right" | "reveal";
}

const fresh = (): QState => ({ selected: null, attempts: 0, hintShown: false, phase: "answer" });

/** An easier item (difficulty easy) that cites a paragraph shared with the missed one. */
export function easierFollowUp(quiz: QuizItem[], current: number): number {
  const q = quiz[current];
  return quiz.findIndex((o, idx) => idx !== current && o.difficulty === "easy" && o.paragraphIds.some((p) => q.paragraphIds.includes(p)));
}

export default function Quiz() {
  const { data, peek, closeTool, askAbout, recordQuizResult } = useChapter();
  const app = useApp();
  /** Questions already scheduled in this session: FSRS sees each question's first outcome only (plan 6.1). */
  const rated = useRef(new Set<string>());
  const quiz = data.study.quiz;
  const lang = data.content.targetLanguage;
  const ids = useMemo(() => quiz.map((q) => q.id), [quiz]);
  /** The questions of this round in order: all of them or the missed ones, with any easier ones slipped in. */
  const [queue, setQueue] = useState<string[]>(ids);
  const [at, setAt] = useState(0);
  const [s, setS] = useState<QState>(fresh);
  /** Whether the first try of each question was right. */
  const [scores, setScores] = useState<Record<string, boolean>>({});
  /** What was chosen first, for the questions answered in this round. */
  const [picked, setPicked] = useState<Record<string, string>>({});
  const [finished, setFinished] = useState(false);
  /** An earlier question being looked at, and a second go at it that does not count ("" until something is picked). */
  const [view, setView] = useState<number | null>(null);
  const [redo, setRedo] = useState<string | null>(null);
  const [why, setWhy] = useState<QuizItem | null>(null);
  const [resumed, setResumed] = useState(0);
  const [ready, setReady] = useState(false);
  const started = useRef(Date.now());
  const hintsUsed = useRef(0);
  const question = useRef<HTMLFieldSetElement>(null);
  const main = useRef<HTMLButtonElement>(null);
  const moved = useRef(false);
  const ctx = { classCode: data.classCode, chapterId: data.pack.chapterId, chapterVersion: data.pack.version };

  // A quiz left halfway carries on at the same question.
  useEffect(() => {
    let live = true;
    void getProgress(ctx.chapterId).then((p) => {
      if (!live) return;
      const place = p.quizPlace;
      if (place) {
        const round = place.queue?.every((id) => ids.includes(id)) ? place.queue : ids;
        if (place.at < round.length && (place.at > 0 || round !== ids)) {
          setQueue(round);
          setAt(place.at);
          setScores(place.scores);
          setPicked(place.picked ?? {});
          if (place.at > 0) setResumed(place.at + 1);
        }
      }
      setReady(true);
    });
    return () => {
      live = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ctx.chapterId]);

  // Focus follows the task: to the result when it appears, to the question after moving.
  useEffect(() => {
    if (s.phase !== "answer") main.current?.focus({ preventScroll: true });
  }, [s.phase]);
  useEffect(() => {
    if (moved.current) question.current?.focus({ preventScroll: true });
  }, [at, view]);

  if (!quiz.length) return <p className="muted">{t("quiz.none")}</p>;
  if (!ready) return <p className="muted" role="status">{t("common.loading")}</p>;

  const byId = (id: string) => quiz.find((x) => x.id === id) as QuizItem;

  const keepPlace = (n: number, round: string[], marks: Record<string, boolean>, chosen: Record<string, string>) =>
    void updateProgress(ctx.chapterId, (p) => {
      p.quizPlace = { at: n, queue: round, scores: marks, picked: chosen };
      p.lastPractice = "quiz";
    });

  const goTo = (n: number) => {
    moved.current = true;
    setAt(n);
    setS(fresh());
    setView(null);
    setRedo(null);
    setResumed(0);
    started.current = Date.now();
    hintsUsed.current = 0;
  };

  const startRound = (round: string[], marks: Record<string, boolean>) => {
    setQueue(round);
    setScores(marks);
    setPicked({});
    setFinished(false);
    goTo(0);
    keepPlace(0, round, marks, {});
  };

  if (finished) {
    const right = quiz.filter((x) => scores[x.id]).length;
    const missed = ids.filter((id) => scores[id] === false);
    return (
      <PracticeFrame
        title={t("tile.quiz")}
        at={1}
        total={1}
        count={t("practice.done")}
        onClose={closeTool}
        foot={
          <>
            {missed.length ? (
              <button type="button" className="btn" onClick={() => startRound(missed, scores)}>
                {missed.length === 1 ? t("quiz.practise_one") : t("quiz.practise_missed", { n: missed.length })}
              </button>
            ) : (
              <button type="button" className="btn" onClick={closeTool}>{t("study.back")}</button>
            )}
            <button type="button" className="link-btn" onClick={() => startRound(ids, {})}>{t("quiz.again")}</button>
          </>
        }
      >
        <div className="practice-end">
          <p className="practice-big" role="status">{t("quiz.score", { right, total: quiz.length })}</p>
          <p className="muted small">{t("quiz.tap_why")}</p>
        </div>
        <ul className="why-list">
          {quiz.map((x, n) => (
            <li key={x.id}>
              <button type="button" className="why-row" aria-haspopup="dialog" onClick={() => setWhy(x)}>
                <span className={`why-mark ${scores[x.id] ? "good" : "look"}`} aria-hidden="true">{scores[x.id] ? "✓" : "↻"}</span>
                <span className="why-text">
                  <small className="muted">{t("quiz.n", { n: n + 1 })}</small>
                  <span lang={lang}>{x.stem}</span>
                </span>
                <span className="sr-only">{t(scores[x.id] ? "quiz.right" : "quiz.wrong")}</span>
              </button>
            </li>
          ))}
        </ul>
        {why && (
          <Dialog sheet title={t("quiz.why")} onClose={() => setWhy(null)}>
            <p lang={lang}><strong>{why.stem}</strong></p>
            <p lang={lang} className="why-answer">✓ {why.options.find((o) => o.id === why.correctOptionId)?.text}</p>
            <p lang={lang}>{why.explanation}</p>
            <details>
              <summary>{t("practice.from")}</summary>
              <SourceText ids={why.paragraphIds} />
            </details>
          </Dialog>
        )}
      </PracticeFrame>
    );
  }

  const last = at === queue.length - 1;

  if (view !== null) {
    const q = byId(queue[view]);
    const mine = picked[q.id] ?? null;
    const trying = redo !== null;
    const chosen = trying ? redo || null : mine;
    const shown = !trying || !!redo;
    const tag = trying ? "quiz.trying" : !mine ? "quiz.earlier_other" : mine === q.correctOptionId ? "quiz.earlier_right" : "quiz.earlier";
    return (
      <PracticeFrame
        title={t("tile.quiz")}
        at={view}
        total={queue.length}
        onClose={closeTool}
        foot={
          <NavRow prev={view > 0 ? <PrevButton label={t("practice.prev_q")} onClick={() => { setView(view - 1); setRedo(null); }} /> : undefined}>
            <button type="button" className="btn" onClick={() => { setView(view + 1 >= at ? null : view + 1); setRedo(null); }}>
              {view === at - 1 ? t("quiz.back_to", { n: at + 1 }) : t("review.next")}
            </button>
          </NavRow>
        }
      >
        <p><span className="badge info">{t(tag)}</span></p>
        <fieldset ref={question} className="quiz-q" tabIndex={-1}>
          <legend lang={lang} className="quiz-stem">{q.stem}</legend>
          <Options
            name={`earlier-${q.id}`}
            options={q.options}
            lang={lang}
            selected={chosen}
            onSelect={setRedo}
            right={shown ? q.correctOptionId : null}
            wrong={shown && chosen !== q.correctOptionId ? chosen : null}
            locked={shown}
          />
        </fieldset>
        {shown ? (
          <>
            <p className="hint" lang={lang}>{q.explanation}</p>
            <p className="row">
              <button type="button" className="link-btn" onClick={() => peek(q.paragraphIds)}>{fromLabel(data.content, q.paragraphIds)}</button>
              <button type="button" className="link-btn" onClick={() => setRedo("")}>{t(trying ? "quiz.try_again" : "quiz.try_it")}</button>
            </p>
          </>
        ) : (
          <p className="muted small">{t("quiz.pick_again")}</p>
        )}
      </PracticeFrame>
    );
  }

  const q = byId(queue[at]);

  const check = () => {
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
    const first = !(q.id in picked);
    const marks = first ? { ...scores, [q.id]: correct } : scores;
    const chosen = first ? { ...picked, [q.id]: s.selected } : picked;
    setScores(marks);
    setPicked(chosen);
    buzz(app.profile.prefs.haptics, correct ? "right" : "wrong");
    const phase = correct ? "right" : attempts >= 2 ? "reveal" : "wrong";
    // An answered question is behind: leaving now carries on with the next one.
    if (phase !== "wrong" && last) {
      void updateProgress(ctx.chapterId, (p) => {
        p.quizDone = true;
        p.lastPractice = "quiz";
        delete p.quizPlace;
      });
    } else keepPlace(phase === "wrong" ? at : at + 1, queue, marks, chosen);
    setS({ ...s, attempts, phase });
  };

  const easierAt = s.phase === "reveal" ? easierFollowUp(quiz, ids.indexOf(q.id)) : -1;
  const easier = easierAt >= 0 && !queue.slice(0, at + 1).includes(ids[easierAt]) ? ids[easierAt] : null;
  const tryEasier = (id: string) => {
    const round = [...queue.slice(0, at + 1), id, ...queue.slice(at + 1).filter((x) => x !== id)];
    setQueue(round);
    keepPlace(at + 1, round, scores, picked);
    goTo(at + 1);
  };

  const prev = at > 0 ? <PrevButton label={t("practice.prev_q")} onClick={() => { moved.current = true; setView(at - 1); setRedo(null); }} /> : undefined;
  const links = (
    <p className="row result-links">
      <button type="button" className="link-btn" onClick={() => peek(q.paragraphIds)}>{fromLabel(data.content, q.paragraphIds)}</button>
      <button type="button" className="link-btn" onClick={() => askAbout(q.stem)}>{t("practice.ask")}</button>
    </p>
  );
  const note = q.options.find((o) => o.id === s.selected)?.ifChosen ?? t("quiz.not_quite");

  const foot =
    s.phase === "answer" ? (
      <NavRow prev={prev}>
        <button type="button" className="btn" disabled={!s.selected} onClick={check}>{t("quiz.check")}</button>
      </NavRow>
    ) : s.phase === "wrong" ? (
      <Result right={false} title={t("quiz.wrong")}>
        <p lang={lang}>{note}</p>
        {links}
        <NavRow prev={prev}>
          <button ref={main} type="button" className="btn" onClick={() => setS((x) => ({ ...x, selected: null, phase: "answer" }))}>{t("quiz.try_again")}</button>
        </NavRow>
      </Result>
    ) : (
      <Result right={s.phase === "right"} title={t(s.phase === "right" ? "quiz.right" : "quiz.reveal")}>
        {s.phase === "reveal" && <p lang={lang}>{note}</p>}
        <p lang={lang}>{q.explanation}</p>
        {links}
        <NavRow prev={prev}>
          <button ref={main} type="button" className="btn" onClick={() => (last ? setFinished(true) : goTo(at + 1))}>
            {t(last ? "quiz.see_score" : "quiz.next")}
          </button>
        </NavRow>
        {easier && (
          <button type="button" className="link-btn" onClick={() => tryEasier(easier)}>{t("quiz.easier")}</button>
        )}
      </Result>
    );

  return (
    <PracticeFrame title={t("tile.quiz")} at={at} total={queue.length} onClose={closeTool} foot={foot}>
      <p className="sr-only">{t("quiz.progress", { n: at + 1, total: queue.length })}</p>
      {resumed > 0 && (
        <p className="resume-note muted small">
          {t("practice.resume_q", { n: resumed })}
          <button type="button" className="link-btn" onClick={() => startRound(ids, {})}>{t("practice.from_start")}</button>
        </p>
      )}
      <fieldset ref={question} className="quiz-q" tabIndex={-1}>
        <legend lang={lang} className="quiz-stem">{q.stem}</legend>
        <Options
          name={`q-${q.id}`}
          options={q.options}
          lang={lang}
          selected={s.selected}
          onSelect={(id) => setS((x) => ({ ...x, selected: id }))}
          right={s.phase === "right" || s.phase === "reveal" ? q.correctOptionId : null}
          wrong={s.phase === "wrong" || s.phase === "reveal" ? s.selected : null}
          locked={s.phase !== "answer"}
        />
      </fieldset>
      {s.hintShown ? (
        <p className="hint" lang={lang} role="note">
          <strong>{t("quiz.hint")}: </strong>
          {q.hint}
        </p>
      ) : (
        s.phase === "answer" && (
          <button
            type="button"
            className="link-btn hint-btn"
            onClick={() => {
              hintsUsed.current += 1;
              setS((x) => ({ ...x, hintShown: true }));
            }}
          >
            {t("quiz.hint_btn")}
          </button>
        )
      )}
    </PracticeFrame>
  );
}
