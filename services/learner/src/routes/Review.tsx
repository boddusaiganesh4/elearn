import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { Dialog } from "../components/Dialog";
import { Icon } from "../components/Icon";
import { PracticeFrame } from "../components/PracticeFrame";
import { buzz, FlipCard, NavRow, Options, PrevButton, RecallFoot, Result } from "../components/study/practice";
import { db, updateProgress, type Ease, type ReviewRow } from "../db/db";
import { t } from "../i18n";
import { buildQueue, DEFAULT_NEW_PER_DAY, dueBetween, formatInterval, liveKeys, newCandidates, nodeClue, preview, quizEase, type ReviewItem, type SrsOptions } from "../lib/srs";
import type { MindNode, QuizItem } from "../lib/types";
import { useApp } from "../state/app";
import { back, chapterPath, navigate } from "../state/router";
import { loadStudySets, openedChapters, rateItem, restoreItem, type ChapterStudy } from "../state/reviews";
import { recordEvent, syncNow } from "../sync/outbox";
import { stripMarkers } from "../tutor/search";
import { tutorUsedSince } from "../tutor/usage";

/** Items rated Again or still in a learning step come back in the same session if they are due within this window. */
const SAME_SESSION_MS = 30 * 60_000;

/** What one rating changed, so going back can show it again or take it back. */
interface Done {
  ease: Ease;
  prev?: ReviewRow;
  /** The entry added at the end of the queue so the item comes back. */
  again?: ReviewItem;
}

/** A quiz answer already given, kept while the student looks at an earlier item. */
interface Answer {
  selected: string;
  hint: boolean;
  correct: boolean;
  ease: Ease;
}

/** Today's review (plan 6.1): due flashcards, quiz questions and map nodes from every installed chapter, scheduled by FSRS. */
export function Review() {
  const app = useApp();
  const opts: SrsOptions = useMemo(() => ({ short: !!app.profile.prefs.srsShort }), [app.profile.prefs.srsShort]);
  const newPerDay = app.profile.prefs.srsNewPerDay ?? DEFAULT_NEW_PER_DAY;
  const [sets, setSets] = useState<ChapterStudy[] | null>(null);
  const [rows, setRows] = useState<Map<string, ReviewRow>>(new Map());
  const [queue, setQueue] = useState<ReviewItem[] | null>(null);
  const [pos, setPos] = useState(0);
  /** An earlier item being looked at again. */
  const [view, setView] = useState<number | null>(null);
  const history = useRef<Done[]>([]);
  const answers = useRef<Record<number, Answer>>({});
  const busy = useRef(false);
  const heading = useRef<HTMLHeadingElement>(null);
  const packKey = app.packs.map((p) => `${p.chapterId}@${p.version}`).join();

  useEffect(() => {
    let live = true;
    void (async () => {
      const loaded = await loadStudySets(app.packs, app.profile.prefs.chapterLanguage);
      const all = await db.reviews.toArray();
      const opened = await openedChapters();
      if (!live) return;
      const keys = liveKeys(new Map(loaded.map((s) => [s.pack.chapterId, s.live])));
      const fresh = loaded.filter((s) => opened.has(s.pack.chapterId)).flatMap((s) => newCandidates(s.pack.chapterId, s.study));
      setSets(loaded);
      setRows(new Map(all.map((r) => [`${r.chapterId}:${r.itemId}`, r])));
      setQueue(buildQueue(all, fresh, keys, Date.now(), newPerDay));
      setPos(0);
      setView(null);
      history.current = [];
      answers.current = {};
    })();
    return () => {
      live = false;
    };
    // Built once per visit (and when packs change): a stable queue, not one that reshuffles under the learner.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [packKey]);

  const current = view ?? pos;
  useEffect(() => {
    if (queue && current > 0) heading.current?.focus({ preventScroll: true });
  }, [current, queue]);

  if (!sets || !queue) return <p className="pad" role="status">{t("common.loading")}</p>;

  const item = queue[current];
  const set = item && sets.find((s) => s.pack.chapterId === item.chapterId);
  const exit = () => back("/");

  const rate = async (ease: Ease) => {
    if (!item || !set || busy.current) return;
    busy.current = true;
    buzz(app.profile.prefs.haptics, "tap");
    const now = Date.now();
    const i = current;
    const old = view === null ? undefined : history.current[i];
    if (old) await restoreItem(item.chapterId, item.itemId, old.prev);
    const prev = await db.reviews.get([item.chapterId, item.itemId]);
    const row = await rateItem(item.chapterId, item.kind, item.ref, ease, opts, now);
    setRows((m) => new Map(m).set(`${row.chapterId}:${row.itemId}`, row));
    if (item.kind === "card") {
      const ctx = { classCode: set.pack.classCode, chapterId: set.pack.chapterId, chapterVersion: set.pack.version };
      void recordEvent("flashcard_reviewed", { cardId: item.ref, rating: ease }, ctx);
      void updateProgress(item.chapterId, (p) => {
        p.flashRatings[item.ref] = ease;
      });
      void syncNow(set.pack.classCode);
    }
    // Learning steps (minutes) come back later in this session, after the other items.
    let next = queue;
    let again = old?.again;
    const soon = row.due - now < SAME_SESSION_MS;
    if (again && !soon && next.indexOf(again) >= pos) {
      next = next.filter((x) => x !== again);
      again = undefined;
    } else if (!again && soon) {
      again = { ...item };
      next = [...next, again];
    }
    history.current[i] = { ease, prev, again };
    setQueue(next);
    if (view === null) setPos(pos + 1);
    else setView(i + 1 >= pos ? null : i + 1);
    busy.current = false;
  };

  if (!item || !set) {
    const keys = liveKeys(new Map(sets.map((s) => [s.pack.chapterId, s.live])));
    const now = Date.now();
    const tomorrow = dueBetween([...rows.values()], keys, now, now + 86_400_000);
    const done = history.current;
    const missed = [...new Set(queue.slice(0, done.length).filter((_, n) => done[n]?.ease === "again").map((x) => promptOf(x, sets)))];
    return (
      <div className="pad review">
        <PracticeFrame
          title={t("review.title")}
          heading="h1"
          at={1}
          total={1}
          count={t("practice.done")}
          onClose={exit}
          closeLabel={t("review.exit")}
          foot={<button type="button" className="btn" onClick={exit}>{t("review.home")}</button>}
        >
          <div className="practice-end">
            <span className="tile-icon" aria-hidden="true"><Icon name="check" /></span>
            <h2 tabIndex={-1} ref={heading}>{queue.length ? t("review.done") : t("review.empty")}</h2>
            {queue.length > 0 && <p role="status">{t("review.tally", { n: done.length, again: done.filter((x) => x.ease === "again").length })}</p>}
            <p className="muted">{tomorrow ? t("review.next_count", { n: tomorrow }) : t("review.next_none")}</p>
            {!sets.length && <p className="muted">{t("review.no_chapters")}</p>}
            {sets.length > 0 && !queue.length && !rows.size && <p className="muted">{t("review.no_opened")}</p>}
          </div>
          {missed.length > 0 && (
            <>
              <h3 className="learn-h">{t("review.missed")}</h3>
              <ul className="weak-list" lang={sets[0]?.lang}>
                {missed.map((m) => (
                  <li key={m} className="card">{m}</li>
                ))}
              </ul>
            </>
          )}
        </PracticeFrame>
      </div>
    );
  }

  const prev = current > 0 ? <PrevButton label={t("practice.prev_q")} onClick={() => setView(current - 1)} /> : undefined;
  const frame = (body: ReactNode, foot: ReactNode) => (
    <PracticeFrame title={t("review.title")} heading="h1" at={current} total={queue.length} onClose={exit} closeLabel={t("review.exit")} foot={foot}>
      <p className="review-meta muted small">
        <span className="badge info">{t(`review.kind.${item.kind}`)}</span> <span lang={set.lang}>{set.title}</span>
      </p>
      <h2 ref={heading} tabIndex={-1} className="sr-only">{t("review.prompt")}</h2>
      <div className="review-card">{body}</div>
    </PracticeFrame>
  );
  const key = `${current}:${item.itemId}`;

  if (item.kind === "quiz") {
    const q = set.study.quiz.find((x) => x.id === item.ref);
    if (!q) return null;
    return (
      <div className="pad review">
        <QuizReview
          key={key}
          q={q}
          set={set}
          row={rows.get(`${item.chapterId}:${item.itemId}`)}
          opts={opts}
          uiLang={app.profile.uiLang}
          haptics={app.profile.prefs.haptics}
          answer={answers.current[current]}
          earlier={view !== null}
          onAnswer={(a) => (answers.current[current] = a)}
          onNext={(ease) => (view === null ? void rate(ease) : setView(view + 1 >= pos ? null : view + 1))}
          prev={prev}
          frame={frame}
        />
      </div>
    );
  }

  let front: ReactNode = null;
  let answer: ReactNode = null;
  let paragraphs: string[] = [];
  if (item.kind === "card") {
    const c = set.study.flashcards.find((x) => x.id === item.ref);
    if (!c) return null;
    front = <p className="flash-text">{c.front}</p>;
    answer = <p className="flash-text">{c.back}</p>;
    paragraphs = c.paragraphIds;
  } else {
    const n = set.mindmap.nodes.find((x) => x.id === item.ref);
    const info = n && nodeClue(n, set.mindmap.nodes);
    if (!n || !info) return null;
    front = (
      <>
        <p className="node-path">{[...info.path, "?"].join(" › ")}</p>
        <p className="muted small">{n.definition ? t("review.node_from_definition") : t("review.node_from_children")}</p>
        <ul className="node-clue">{info.clue.map((c, i) => <li key={i}>{c}</li>)}</ul>
      </>
    );
    answer = <NodeAnswer n={n} />;
    paragraphs = n.paragraphIds;
  }
  return (
    <div className="pad review">
      <RecallReview
        key={key}
        set={set}
        front={front}
        answer={answer}
        paragraphs={paragraphs}
        card={rows.get(`${item.chapterId}:${item.itemId}`)?.card}
        opts={opts}
        uiLang={app.profile.uiLang}
        four={!!app.profile.prefs.fourChoices}
        earlier={view !== null}
        onRate={(e) => void rate(e)}
        prev={prev}
        frame={frame}
      />
    </div>
  );
}

/** The question side of an item, for the list of what to practise again. */
function promptOf(item: ReviewItem, sets: ChapterStudy[]): string {
  const set = sets.find((s) => s.pack.chapterId === item.chapterId);
  if (!set) return "";
  if (item.kind === "card") return set.study.flashcards.find((x) => x.id === item.ref)?.front ?? "";
  if (item.kind === "quiz") return set.study.quiz.find((x) => x.id === item.ref)?.stem ?? "";
  return set.mindmap.nodes.find((x) => x.id === item.ref)?.label ?? "";
}

function NodeAnswer({ n }: { n: MindNode }) {
  return (
    <>
      <p className="flash-text"><strong>{n.label}</strong></p>
      {n.example && <p><strong>{t("mm.example")}: </strong>{n.example}</p>}
    </>
  );
}

/** "From the chapter" outside a chapter screen: the text in a panel, with the way to read it there. */
function ReviewSource({ set, ids }: { set: ChapterStudy; ids: string[] }) {
  const app = useApp();
  const [open, setOpen] = useState(false);
  const level = app.profile.prefs.level;
  const found = set.content.paragraphs.filter((p) => ids.includes(p.id));
  if (!found.length) return null;
  const read = () => navigate(chapterPath(set.pack.chapterId, "read", { p: found[0].id }), { replace: !!history.state?.sheet });
  return (
    <>
      <button type="button" className="link-btn from-btn" onClick={() => setOpen(true)}>{t("practice.from")}</button>
      {open && (
        <Dialog sheet title={t("peek.title")} onClose={() => setOpen(false)}>
          {found.map((p) => (
            <p key={p.id} className="peek-text" lang={level === "source" ? "en" : set.lang}>
              {p.sentences.map((s) => stripMarkers(level === "source" ? s.source : s[level])).join(" ")}
            </p>
          ))}
          <button type="button" className="btn ghost" onClick={read}>{t("peek.read")}</button>
        </Dialog>
      )}
    </>
  );
}

interface RecallProps {
  set: ChapterStudy;
  front: ReactNode;
  answer: ReactNode;
  paragraphs: string[];
  card: ReviewRow["card"] | undefined;
  opts: SrsOptions;
  uiLang: string;
  four: boolean;
  /** Looked at again after it was rated: it starts turned over, and a new choice replaces the old one. */
  earlier: boolean;
  onRate: (e: Ease) => void;
  prev?: ReactNode;
  frame: (body: ReactNode, foot: ReactNode) => ReactNode;
}

/** Flashcards and map nodes: recall, show the answer, then say how it went. */
function RecallReview({ set, front, answer, paragraphs, card, opts, uiLang, four, earlier, onRate, prev, frame }: RecallProps) {
  const [shown, setShown] = useState(earlier);
  return frame(
    <>
      <FlipCard flipped={shown} onFlip={() => setShown((v) => !v)} onSwipe={(known) => onRate(known ? "good" : "again")} lang={set.lang}>
        {shown ? <div className="review-answer">{answer}</div> : front}
      </FlipCard>
      {shown && <ReviewSource set={set} ids={paragraphs} />}
    </>,
    <RecallFoot flipped={shown} onFlip={() => setShown(true)} onRate={onRate} prev={prev} four={four} card={card} opts={opts} uiLang={uiLang} />,
  );
}

interface QuizProps {
  q: QuizItem;
  set: ChapterStudy;
  row: ReviewRow | undefined;
  opts: SrsOptions;
  uiLang: string;
  haptics: boolean | undefined;
  answer: Answer | undefined;
  /** Looked at again after it was rated: shown as it was answered. */
  earlier: boolean;
  onAnswer: (a: Answer) => void;
  onNext: (e: Ease) => void;
  prev?: ReactNode;
  frame: (body: ReactNode, foot: ReactNode) => ReactNode;
}

/** Quiz questions: one attempt, then the misconception note for the chosen option, and an automatic rating. */
function QuizReview({ q, set, row, opts, uiLang, haptics, answer, earlier, onAnswer, onNext, prev, frame }: QuizProps) {
  const [selected, setSelected] = useState<string | null>(answer?.selected ?? null);
  const [hint, setHint] = useState(answer?.hint ?? false);
  const [result, setResult] = useState<Answer | undefined>(answer);
  const started = useRef(Date.now());
  const nextBtn = useRef<HTMLButtonElement>(null);
  const next = useMemo(() => preview(row?.card, Date.now(), opts), [row, opts]);
  useEffect(() => {
    if (result) nextBtn.current?.focus({ preventScroll: true });
  }, [result]);

  const check = () => {
    if (!selected) return;
    const correct = selected === q.correctOptionId;
    const given = { selected, hint, correct, ease: quizEase(correct, 1, hint ? 1 : 0) };
    setResult(given);
    onAnswer(given);
    buzz(haptics, correct ? "right" : "wrong");
    const ctx = { classCode: set.pack.classCode, chapterId: set.pack.chapterId, chapterVersion: set.pack.version };
    void recordEvent("quiz_attempted", { quizId: q.id, selectedOptionId: selected, correct, hintsUsed: hint ? 1 : 0, timeMs: Date.now() - started.current, tutorUsedFirst: tutorUsedSince(ctx.chapterId, started.current) }, ctx);
    void updateProgress(set.pack.chapterId, (p) => {
      p.quizResults = [...p.quizResults, { quizId: q.id, correct, at: new Date().toISOString() }];
    });
    void syncNow(set.pack.classCode);
  };
  const picked = q.options.find((o) => o.id === selected);

  return frame(
    <>
      <fieldset className="quiz-q">
        <legend className="quiz-stem review-stem" lang={set.lang}>{q.stem}</legend>
        <Options name={`rv-${q.id}`} options={q.options} lang={set.lang} selected={selected} onSelect={setSelected} right={result ? q.correctOptionId : null} wrong={result && !result.correct ? selected : null} locked={!!result} />
      </fieldset>
      {!result && (hint ? (
        <p className="hint" lang={set.lang} role="note"><strong>{t("quiz.hint")}: </strong>{q.hint}</p>
      ) : (
        <button type="button" className="link-btn hint-btn" onClick={() => setHint(true)}>{t("quiz.hint_btn")}</button>
      ))}
    </>,
    !result ? (
      <NavRow prev={prev}>
        <button type="button" className="btn" disabled={!selected} onClick={check}>{t("quiz.check")}</button>
      </NavRow>
    ) : (
      <Result right={result.correct} title={t(result.correct ? "quiz.right" : "quiz.reveal")}>
        {!result.correct && picked?.ifChosen && <p className="misconception"><strong lang={uiLang}>{t("review.why_tempting")}: </strong><span lang={set.lang}>{picked.ifChosen}</span></p>}
        <p lang={set.lang}>{q.explanation}</p>
        {!earlier && <p className="muted small">{t("review.quiz_next", { when: formatInterval(next[result.ease], uiLang) })}</p>}
        <ReviewSource set={set} ids={q.paragraphIds} />
        <NavRow prev={prev}>
          <button ref={nextBtn} type="button" className="btn" onClick={() => onNext(result.ease)}>{t("review.next")}</button>
        </NavRow>
      </Result>
    ),
  );
}
