import { useEffect, useMemo, useRef, useState } from "react";
import { db, getProgress, updateProgress, type Ease, type ReviewRow } from "../../db/db";
import { PracticeFrame } from "../PracticeFrame";
import { t } from "../../i18n";
import { recordEvent, syncNow } from "../../sync/outbox";
import { useChapter } from "../../state/chapter";
import { useLive } from "../../state/hooks";
import { useApp } from "../../state/app";
import { rateItem, restoreItem } from "../../state/reviews";
import { chapterPath, navigate } from "../../state/router";
import { itemId, type SrsOptions } from "../../lib/srs";
import type { Flashcard } from "../../lib/types";
import { Cites, Markup } from "../Markup";
import { buzz, FlipCard, NavRow, PrevButton, RecallFoot } from "./practice";

/** Flashcards for one chapter, scheduled by FSRS (plan 6.1): due cards first, then new ones, then the rest for extra practice. */
export function Flashcards() {
  const { data, peek, closeTool } = useChapter();
  const app = useApp();
  const opts: SrsOptions = useMemo(() => ({ short: !!app.profile.prefs.srsShort }), [app.profile.prefs.srsShort]);
  const chapterId = data.pack.chapterId;
  const lang = data.content.targetLanguage;
  const cards = data.study.flashcards;
  const [order, setOrder] = useState<Flashcard[] | null>(null);
  const [rows, setRows] = useState<Map<string, ReviewRow>>(new Map());
  /** The latest rating of each card. */
  const [marks, setMarks] = useState<Record<string, string>>({});
  const [i, setI] = useState(0);
  const [flipped, setFlipped] = useState(false);
  const [resumed, setResumed] = useState(0);
  /** What each rating of this visit changed, so "Previous card" can take it back. */
  const history = useRef<{ prev?: ReviewRow; mark?: string; added: boolean }[]>([]);
  const busy = useRef(false);
  const ctx = { classCode: data.classCode, chapterId, chapterVersion: data.pack.version };

  useEffect(() => {
    let live = true;
    void Promise.all([db.reviews.where("chapterId").equals(chapterId).toArray(), getProgress(chapterId)]).then(([all, progress]) => {
      if (!live) return;
      const byId = new Map(all.map((r) => [r.itemId, r]));
      setRows(byId);
      setMarks({ ...progress.flashRatings });
      // Cards left halfway carry on in the same order, unless the chapter has changed since.
      const place = progress.cardsPlace;
      const kept = place?.ids.map((id) => cards.find((c) => c.id === id)).filter((c): c is Flashcard => !!c);
      if (place && kept && kept.length === place.ids.length && place.at > 0 && place.at < kept.length) {
        setOrder(kept);
        setI(place.at);
        setResumed(place.at + 1);
      } else setOrder(cardOrder(cards, byId, Date.now()));
    });
    return () => {
      live = false;
    };
  }, [chapterId, cards]);

  if (!cards.length) return <p className="muted">{t("cards.none")}</p>;
  if (!order) return <p className="muted" role="status">{t("common.loading")}</p>;
  const done = i >= order.length;
  const card = order[i];

  const keepPlace = (p: { cardsPlace?: { ids: string[]; at: number; again: number } }, round: Flashcard[], at: number) => {
    const ids = round.map((c) => c.id);
    if (at > 0 && at < ids.length) p.cardsPlace = { ids, at, again: ids.length - new Set(ids).size };
    else delete p.cardsPlace;
  };

  const rate = async (ease: Ease) => {
    if (busy.current) return;
    busy.current = true;
    buzz(app.profile.prefs.haptics, "tap");
    const prev = await db.reviews.get([chapterId, itemId("card", card.id)]);
    const row = await rateItem(chapterId, "card", card.id, ease, opts);
    setRows((m) => new Map(m).set(row.itemId, row));
    // A card still being learned comes back once at the end of the same session.
    const added = ease === "again" && order.filter((c) => c.id === card.id).length === 1;
    const round = added ? [...order, card] : order;
    history.current[i] = { prev, mark: marks[card.id], added };
    await updateProgress(chapterId, (p) => {
      p.flashRatings[card.id] = ease;
      p.lastPractice = "cards";
      keepPlace(p, round, i + 1);
    });
    void recordEvent("flashcard_reviewed", { cardId: card.id, rating: ease }, ctx);
    void syncNow(data.classCode);
    setOrder(round);
    setMarks((m) => ({ ...m, [card.id]: ease }));
    setI(i + 1);
    setFlipped(false);
    setResumed(0);
    busy.current = false;
  };

  const previous = async () => {
    if (busy.current || i === 0) return;
    busy.current = true;
    const h = history.current[i - 1];
    history.current.length = i - 1;
    const last = order[i - 1];
    let round = order;
    if (h) {
      await restoreItem(chapterId, itemId("card", last.id), h.prev);
      if (h.added) round = order.slice(0, -1);
      await updateProgress(chapterId, (p) => {
        if (h.mark) p.flashRatings[last.id] = h.mark;
        else delete p.flashRatings[last.id];
        keepPlace(p, round, i - 1);
      });
      setRows((m) => {
        const next = new Map(m);
        if (h.prev) next.set(h.prev.itemId, h.prev);
        else next.delete(itemId("card", last.id));
        return next;
      });
    }
    setOrder(round);
    setI(i - 1);
    setFlipped(true);
    setResumed(0);
    busy.current = false;
  };

  const start = (round: Flashcard[]) => {
    history.current = [];
    void updateProgress(chapterId, (p) => {
      delete p.cardsPlace;
    });
    setOrder(round);
    setI(0);
    setFlipped(false);
    setResumed(0);
  };

  const prev = i > 0 ? <PrevButton label={t("practice.prev_card")} onClick={() => void previous()} /> : undefined;

  if (done) {
    const all = [...new Map(order.map((c) => [c.id, c])).values()];
    const weak = all.filter((c) => marks[c.id] === "again");
    return (
      <PracticeFrame
        title={t("tile.flashcards")}
        at={1}
        total={1}
        count={t("practice.done")}
        onClose={closeTool}
        foot={
          <>
            <NavRow prev={prev}>
              {weak.length ? (
                <button type="button" className="btn" onClick={() => start(weak)}>
                  {weak.length === 1 ? t("cards.practise_one") : t("cards.practise", { n: weak.length })}
                </button>
              ) : data.study.quiz.length ? (
                <button type="button" className="btn" onClick={() => navigate(chapterPath(chapterId, "quiz"), { replace: true })}>{t("cards.next_quiz")}</button>
              ) : (
                <button type="button" className="btn" onClick={closeTool}>{t("study.back")}</button>
              )}
            </NavRow>
            <button type="button" className="link-btn" onClick={() => start(cardOrder(cards, rows, Date.now()))}>{t("cards.restart")}</button>
          </>
        }
      >
        <div className="practice-end">
          <p className="practice-big" role="status">{t("cards.known", { known: all.length - weak.length, total: all.length })}</p>
          <p className="muted">{weak.length ? (weak.length === 1 ? t("cards.need_one") : t("cards.need", { n: weak.length })) : t("cards.all_known")}</p>
        </div>
        {weak.length > 0 && (
          <ul className="weak-list" lang={lang}>
            {weak.map((c) => (
              <li key={c.id} className="card">{c.front}</li>
            ))}
          </ul>
        )}
        <p className="muted small practice-end">{t("cards.come_back")}</p>
      </PracticeFrame>
    );
  }

  return (
    <PracticeFrame
      title={t("tile.flashcards")}
      at={i}
      total={order.length}
      onClose={closeTool}
      foot={
        <RecallFoot flipped={flipped} onFlip={() => setFlipped(true)} onRate={(e) => void rate(e)} prev={prev} four={!!app.profile.prefs.fourChoices} card={rows.get(itemId("card", card.id))?.card} opts={opts} uiLang={app.profile.uiLang} />
      }
    >
      <p className="sr-only">{t("cards.progress", { n: i + 1, total: order.length })}</p>
      {resumed > 0 && (
        <p className="resume-note muted small">
          {t("practice.resume_card", { n: resumed })}
          <button type="button" className="link-btn" onClick={() => start(cardOrder(cards, rows, Date.now()))}>{t("practice.from_start")}</button>
        </p>
      )}
      <FlipCard flipped={flipped} onFlip={() => setFlipped((f) => !f)} onSwipe={(known) => void rate(known ? "good" : "again")} lang={lang}>
        <p className="flash-text">{flipped ? card.back : card.front}</p>
      </FlipCard>
      {flipped && card.paragraphIds.length > 0 && (
        <button type="button" className="link-btn from-btn" onClick={() => peek(card.paragraphIds)}>{t("practice.from")}</button>
      )}
    </PracticeFrame>
  );
}

/** Due cards (oldest first), then new cards in pack order, then cards not yet due (soonest first). */
export function cardOrder(cards: Flashcard[], rows: Map<string, ReviewRow>, now: number): Flashcard[] {
  const r = (c: Flashcard) => rows.get(itemId("card", c.id));
  const due = cards.filter((c) => r(c) && r(c)!.due <= now).sort((a, b) => r(a)!.due - r(b)!.due);
  const fresh = cards.filter((c) => !r(c));
  const later = cards.filter((c) => r(c) && r(c)!.due > now).sort((a, b) => r(a)!.due - r(b)!.due);
  return [...due, ...fresh, ...later];
}

export function KeyTerms() {
  const { data } = useChapter();
  const lang = data.content.targetLanguage;
  const progress = useLive(() => db.progress.get(data.pack.chapterId), [data.pack.chapterId], undefined);
  const saved = new Set(progress?.savedWords ?? []);
  const ctx = { classCode: data.classCode, chapterId: data.pack.chapterId, chapterVersion: data.pack.version };
  const save = async (termId: string) => {
    if (saved.has(termId)) return;
    await updateProgress(data.pack.chapterId, (p) => {
      p.savedWords = [...new Set([...p.savedWords, termId])];
    });
    void recordEvent("word_saved", { termId }, ctx);
    void syncNow(data.classCode);
  };
  return (
    <ul className="terms">
      {data.glossary.terms.map((term) => (
        <li key={term.id} className="card">
          <h3>
            <span lang={lang}>{term.localized}</span> <span className="muted" lang="en">({term.en})</span>
          </h3>
          <p lang={lang}>{term.definition}</p>
          <p lang={lang}>
            <strong>{t("mm.example")}: </strong>
            {term.example}
          </p>
          <div className="row">
            <button type="button" className="btn ghost" aria-pressed={saved.has(term.id)} onClick={() => void save(term.id)}>
              {saved.has(term.id) ? `✓ ${t("terms.saved")}` : t("terms.save")}
            </button>
            <Cites ids={term.paragraphIds} />
          </div>
        </li>
      ))}
    </ul>
  );
}

export function Summary() {
  const { data, peek } = useChapter();
  const lang = data.content.targetLanguage;
  const { summary, workedExamples = [], comparisonTables = [] } = data.study;
  return (
    <div className="summary">
      <section className="card">
        <h3>{t("summary.title")}</h3>
        <p>
          <Markup text={summary.text} lang={lang} />
        </p>
        <Cites ids={summary.paragraphIds} open={peek} />
      </section>
      {workedExamples.map((w) => (
        <section key={w.id} className="card" lang={lang}>
          <h3>{w.title}</h3>
          <ol>
            {w.steps.map((s, k) => (
              <li key={k}>
                <Markup text={s} lang={lang} />
              </li>
            ))}
          </ol>
          <Cites ids={w.paragraphIds} open={peek} />
        </section>
      ))}
      {comparisonTables.map((c) => (
        <section key={c.id} className="card">
          <div className="table-wrap" tabIndex={0} role="region" aria-label={c.title}>
            <table lang={lang}>
              <caption>{c.title}</caption>
              <thead>
                <tr>
                  {c.columns.map((col) => (
                    <th key={col} scope="col">{col}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {c.rows.map((row, r) => (
                  <tr key={r}>
                    {row.map((cell, k) =>
                      k === 0 ? (
                        <th key={k} scope="row"><Markup text={cell} lang={lang} /></th>
                      ) : (
                        <td key={k}><Markup text={cell} lang={lang} /></td>
                      ),
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <Cites ids={c.paragraphIds} open={peek} />
        </section>
      ))}
    </div>
  );
}
