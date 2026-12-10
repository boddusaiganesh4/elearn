import { useEffect, useMemo, useRef, useState } from "react";
import { Icon } from "../components/Icon";
import { Ratings } from "../components/study/Ratings";
import { db, updateProgress, type Ease, type ReviewRow } from "../db/db";
import { t } from "../i18n";
import { buildQueue, DEFAULT_NEW_PER_DAY, dueBetween, formatInterval, liveKeys, newCandidates, nodeClue, preview, quizEase, type ReviewItem, type SrsOptions } from "../lib/srs";
import type { Flashcard, MindNode, QuizItem } from "../lib/types";
import { useApp } from "../state/app";
import { back, chapterPath, go } from "../state/router";
import { loadStudySets, rateItem, type ChapterStudy } from "../state/reviews";
import { recordEvent, syncNow } from "../sync/outbox";
import { tutorUsedSince } from "../tutor/usage";

/** Items rated Again or still in a learning step come back in the same session if they are due within this window. */
const SAME_SESSION_MS = 30 * 60_000;

/** Today's review (plan 6.1): due flashcards, quiz questions and map nodes from every installed chapter, scheduled by FSRS. */
export function Review() {
  const app = useApp();
  const opts: SrsOptions = useMemo(() => ({ short: !!app.profile.prefs.srsShort }), [app.profile.prefs.srsShort]);
  const newPerDay = app.profile.prefs.srsNewPerDay ?? DEFAULT_NEW_PER_DAY;
  const [sets, setSets] = useState<ChapterStudy[] | null>(null);
  const [rows, setRows] = useState<Map<string, ReviewRow>>(new Map());
  const [queue, setQueue] = useState<ReviewItem[] | null>(null);
  const [pos, setPos] = useState(0);
  const [tally, setTally] = useState({ done: 0, again: 0 });
  const heading = useRef<HTMLHeadingElement>(null);
  const packKey = app.packs.map((p) => `${p.chapterId}@${p.version}`).join();

  useEffect(() => {
    let live = true;
    void (async () => {
      const loaded = await loadStudySets(app.packs);
      const all = await db.reviews.toArray();
      if (!live) return;
      const keys = liveKeys(new Map(loaded.map((s) => [s.pack.chapterId, s.live])));
      setSets(loaded);
      setRows(new Map(all.map((r) => [`${r.chapterId}:${r.itemId}`, r])));
      setQueue(buildQueue(all, loaded.flatMap((s) => newCandidates(s.pack.chapterId, s.study)), keys, Date.now(), newPerDay));
      setPos(0);
    })();
    return () => {
      live = false;
    };
    // Built once per visit (and when packs change): a stable queue, not one that reshuffles under the learner.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [packKey]);

  useEffect(() => {
    if (queue && pos > 0) heading.current?.focus();
  }, [pos, queue]);

  if (!sets || !queue) return <p className="pad" role="status">{t("common.loading")}</p>;

  const item = queue[pos];
  const set = item && sets.find((s) => s.pack.chapterId === item.chapterId);

  const rate = async (ease: Ease) => {
    if (!item || !set) return;
    const now = Date.now();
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
    setTally((x) => ({ done: x.done + 1, again: x.again + (ease === "again" ? 1 : 0) }));
    // Learning steps (minutes) come back later in this session, after the other items.
    setQueue((q) => (q && row.due - now < SAME_SESSION_MS ? [...q, item] : q));
    setPos((p) => p + 1);
  };

  const finished = pos >= queue.length;
  if (finished) {
    const keys = liveKeys(new Map(sets.map((s) => [s.pack.chapterId, s.live])));
    const now = Date.now();
    const tomorrow = dueBetween([...rows.values()], keys, now, now + 86_400_000);
    return (
      <div className="pad review">
        <section className="card review-done" aria-labelledby="rv-done">
          <span className="tile-icon" aria-hidden="true"><Icon name="check" /></span>
          <h1 id="rv-done" tabIndex={-1} ref={heading}>{queue.length ? t("review.done") : t("review.empty")}</h1>
          {queue.length > 0 && <p role="status">{t("review.tally", { n: tally.done, again: tally.again })}</p>}
          <p className="muted">{tomorrow ? t("review.next_count", { n: tomorrow }) : t("review.next_none")}</p>
          {!sets.length && <p className="muted">{t("review.no_chapters")}</p>}
          <div className="row">
            <button type="button" className="btn" onClick={() => back("/")}>{t("review.home")}</button>
          </div>
        </section>
      </div>
    );
  }

  const left = queue.length - pos;
  return (
    <div className="pad review">
      <div className="review-head">
        <button type="button" className="icon-btn ghost" onClick={() => back("/")} aria-label={t("review.exit")}>
          <Icon name="close" size={20} />
        </button>
        <h1 className="review-title">{t("review.title")}</h1>
        <span className="chip" role="status" aria-live="polite">{t("review.left", { n: left })}</span>
      </div>
      <progress className="review-progress" value={pos} max={queue.length} aria-label={t("review.progress", { n: pos, total: queue.length })} />
      {set && (
        <ReviewCard key={`${pos}:${item.itemId}`} item={item} set={set} row={rows.get(`${item.chapterId}:${item.itemId}`)} opts={opts} onRate={rate} headingRef={heading} uiLang={app.profile.uiLang} />
      )}
    </div>
  );
}

interface CardProps {
  item: ReviewItem;
  set: ChapterStudy;
  row: ReviewRow | undefined;
  opts: SrsOptions;
  onRate: (e: Ease) => void;
  headingRef: React.RefObject<HTMLHeadingElement | null>;
  uiLang: string;
}

function ReviewCard(props: CardProps) {
  const { item, set } = props;
  const kindLabel = t(`review.kind.${item.kind}`);
  const head = (
    <p className="review-meta muted small">
      <span className="badge info">{kindLabel}</span> <span lang={set.lang}>{set.title}</span>
    </p>
  );
  if (item.kind === "quiz") {
    const q = set.study.quiz.find((x) => x.id === item.ref);
    return q ? <QuizReview {...props} q={q} head={head} /> : null;
  }
  if (item.kind === "card") {
    const c = set.study.flashcards.find((x) => x.id === item.ref);
    return c ? <RecallReview {...props} head={head} front={<p className="flash-text">{c.front}</p>} back={<p className="flash-text">{c.back}</p>} paragraph={c.paragraphIds[0]} card={c} /> : null;
  }
  const n = set.mindmap.nodes.find((x) => x.id === item.ref);
  const info = n && nodeClue(n, set.mindmap.nodes);
  if (!n || !info) return null;
  return (
    <RecallReview
      {...props}
      head={head}
      front={
        <>
          <p className="node-path">{[...info.path, "?"].join(" › ")}</p>
          <p className="muted small">{n.definition ? t("review.node_from_definition") : t("review.node_from_children")}</p>
          <ul className="node-clue">{info.clue.map((c, i) => <li key={i}>{c}</li>)}</ul>
        </>
      }
      back={<NodeAnswer n={n} />}
      paragraph={n.paragraphIds[0]}
    />
  );
}

function NodeAnswer({ n }: { n: MindNode }) {
  return (
    <>
      <p className="flash-text"><strong>{n.label}</strong></p>
      {n.example && <p><strong>{t("mm.example")}: </strong>{n.example}</p>}
    </>
  );
}

/** Flashcards and map nodes: recall, show the answer, then rate honestly. */
function RecallReview({ item, set, row, opts, onRate, headingRef, uiLang, head, front, back: answer, paragraph }: CardProps & { head: React.ReactNode; front: React.ReactNode; back: React.ReactNode; paragraph?: string; card?: Flashcard }) {
  const [shown, setShown] = useState(false);
  const showBtn = useRef<HTMLButtonElement>(null);
  const ratings = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (shown) ratings.current?.querySelector<HTMLButtonElement>('[data-ease="good"]')?.focus();
  }, [shown]);
  return (
    <section className="card review-card" aria-labelledby="rv-h">
      {head}
      <h2 id="rv-h" tabIndex={-1} ref={headingRef} className="sr-only">{t("review.prompt")}</h2>
      <div lang={set.lang}>{front}</div>
      {!shown ? (
        <button ref={showBtn} type="button" className="btn review-show" aria-expanded="false" onClick={() => setShown(true)}>
          {t("review.show")}
        </button>
      ) : (
        <>
          <div className="review-answer" lang={set.lang} role="region" aria-label={t("review.answer")}>{answer}</div>
          {paragraph && (
            <button type="button" className="link-btn" onClick={() => go(chapterPath(item.chapterId, "read", { p: paragraph }))}>
              {t("review.read_here")}
            </button>
          )}
          <Ratings ref={ratings} prev={row?.card} opts={opts} onRate={onRate} uiLang={uiLang} />
        </>
      )}
    </section>
  );
}

/** Quiz questions: one attempt, then the misconception note for the chosen option, and an automatic rating. */
function QuizReview({ item, set, row, opts, onRate, headingRef, uiLang, head, q }: CardProps & { head: React.ReactNode; q: QuizItem }) {
  const [selected, setSelected] = useState<string | null>(null);
  const [hint, setHint] = useState(false);
  const [result, setResult] = useState<null | { correct: boolean; ease: Ease }>(null);
  const started = useRef(Date.now());
  const nextBtn = useRef<HTMLButtonElement>(null);
  const next = useMemo(() => preview(row?.card, Date.now(), opts), [row, opts]);
  useEffect(() => {
    if (result) nextBtn.current?.focus();
  }, [result]);

  const check = () => {
    if (!selected) return;
    const correct = selected === q.correctOptionId;
    const ease = quizEase(correct, 1, hint ? 1 : 0);
    setResult({ correct, ease });
    const ctx = { classCode: set.pack.classCode, chapterId: set.pack.chapterId, chapterVersion: set.pack.version };
    void recordEvent("quiz_attempted", { quizId: q.id, selectedOptionId: selected, correct, hintsUsed: hint ? 1 : 0, timeMs: Date.now() - started.current, tutorUsedFirst: tutorUsedSince(ctx.chapterId, started.current) }, ctx);
    void updateProgress(item.chapterId, (p) => {
      p.quizResults = [...p.quizResults, { quizId: q.id, correct, at: new Date().toISOString() }];
    });
    void syncNow(set.pack.classCode);
  };
  const picked = q.options.find((o) => o.id === selected);

  return (
    <section className="card review-card" aria-labelledby="rv-h">
      {head}
      <fieldset className="review-quiz" disabled={!!result}>
        <legend lang={set.lang}>
          <h2 id="rv-h" tabIndex={-1} ref={headingRef} className="review-stem">{q.stem}</h2>
        </legend>
        {q.options.map((o) => (
          <label key={o.id} className={`option ${result && o.id === q.correctOptionId ? "is-correct" : ""}`}>
            <input type="radio" name={`rv-${q.id}`} value={o.id} checked={selected === o.id} onChange={() => setSelected(o.id)} />
            <span lang={set.lang}>{o.text}</span>
            {result && o.id === q.correctOptionId && <strong className="tag ok"> ✓ {t("quiz.correct_option")}</strong>}
            {result && !result.correct && o.id === selected && <span className="tag warn"> ✗ {t("quiz.your_choice")}</span>}
          </label>
        ))}
      </fieldset>
      {hint && !result && <p className="hint" lang={set.lang} role="note"><strong>{t("quiz.hint")}: </strong>{q.hint}</p>}
      {!result ? (
        <div className="row">
          <button type="button" className="btn" disabled={!selected} onClick={check}>{t("quiz.check")}</button>
          <button type="button" className="btn ghost" disabled={hint} onClick={() => setHint(true)}>{t("quiz.hint_btn")}</button>
        </div>
      ) : (
        <>
          <div className={`card feedback ${result.correct ? "good" : "bad"}`} role="status" lang={set.lang}>
            <p><strong>{result.correct ? `✓ ${t("quiz.right")}` : `✗ ${t("quiz.wrong")}`}</strong></p>
            {!result.correct && picked?.ifChosen && <p className="misconception"><strong lang={uiLang}>{t("review.why_tempting")}: </strong>{picked.ifChosen}</p>}
            <p>{q.explanation}</p>
          </div>
          <p className="muted small">{t("review.quiz_next", { when: formatInterval(next[result.ease], uiLang) })}</p>
          <div className="row">
            <button ref={nextBtn} type="button" className="btn" onClick={() => onRate(result.ease)}>{t("review.next")}</button>
            {q.paragraphIds[0] && (
              <button type="button" className="link-btn" onClick={() => go(chapterPath(item.chapterId, "read", { p: q.paragraphIds[0] }))}>{t("review.read_here")}</button>
            )}
          </div>
        </>
      )}
    </section>
  );
}
