import { useEffect, useMemo, useRef, useState } from "react";
import { db, getProgress, updateProgress, type Ease, type ReviewRow } from "../../db/db";
import { PracticeFrame } from "../PracticeFrame";
import { Icon } from "../Icon";
import { fromLabel, pageOf } from "../pages";
import { t } from "../../i18n";
import { recordEvent, syncNow } from "../../sync/outbox";
import { useChapter } from "../../state/chapter";
import { useApp } from "../../state/app";
import { rateItem, restoreItem } from "../../state/reviews";
import { chapterPath, navigate } from "../../state/router";
import { wordsToPractise } from "../../lib/words";
import { itemId, type SrsOptions } from "../../lib/srs";
import type { Flashcard } from "../../lib/types";
import { buzz, CardFront, FlipCard, NavRow, PrevButton, RecallFoot, Score } from "./practice";

/** Flashcards for one chapter, scheduled by FSRS (plan 6.1): due cards first, then new ones, then the rest for extra practice. */
export function Flashcards() {
  const { data, peek, closeTool, only, nodeParam } = useChapter();
  const app = useApp();
  const opts: SrsOptions = useMemo(() => ({ short: !!app.profile.prefs.srsShort }), [app.profile.prefs.srsShort]);
  const chapterId = data.pack.chapterId;
  const lang = data.content.targetLanguage;
  const cards = data.study.flashcards;
  /** The cards of this run: all of them, or only those of the saved words. */
  const [deck, setDeck] = useState<Flashcard[]>(cards);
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
      history.current = [];
      setI(0);
      setFlipped(false);
      setResumed(0);
      if (only) {
        // The cards of the saved words, or of the words that went wrong last time (one of them, when a topic was tapped).
        const words =
          only === "saved" ? new Set(progress.savedWords) : nodeParam ? new Set([nodeParam]) : wordsToPractise(data.glossary.terms, cards, data.study.quiz, progress);
        const mine = cards.filter((c) => c.termId && words.has(c.termId));
        setDeck(mine);
        setOrder(cardOrder(mine, byId, Date.now()));
        return;
      }
      setDeck(cards);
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
  }, [chapterId, cards, only, nodeParam]);

  if (!order) return <p className="muted" role="status">{t("common.loading")}</p>;
  if (!deck.length)
    return (
      <PracticeFrame title={t("tile.flashcards")} chapterId={chapterId} onClose={closeTool} foot={<button type="button" className="btn glow" onClick={closeTool}>{t("common.back")}</button>}>
        <p className="practice-note">{t(!cards.length ? "cards.none" : only === "practise" ? "words.no_practise" : "words.no_saved")}</p>
      </PracticeFrame>
    );
  const done = i >= order.length;
  const card = order[i];

  const keepPlace = (p: { cardsPlace?: { ids: string[]; at: number; again: number } }, round: Flashcard[], at: number) => {
    if (only) return; // a run of saved words leaves the place in the full deck as it was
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
    if (!only)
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
        chapterId={chapterId}
        at={1}
        total={1}
        count={t("practice.done")}
        onClose={closeTool}
        foot={
          <>
            <NavRow prev={prev}>
              {weak.length ? (
                <button type="button" className="btn glow" onClick={() => start(weak)}>
                  {weak.length === 1 ? t("cards.practise_one") : t("cards.practise", { n: weak.length })}
                </button>
              ) : data.study.quiz.length ? (
                <button type="button" className="btn glow" onClick={() => navigate(chapterPath(chapterId, "quiz"), { replace: true })}>{t("cards.next_quiz")}</button>
              ) : (
                <button type="button" className="btn glow" onClick={closeTool}>{t("study.back")}</button>
              )}
            </NavRow>
            {(weak.length > 0 || data.study.quiz.length > 0) && <button type="button" className="link-btn" onClick={closeTool}>{t("study.back")}</button>}
          </>
        }
      >
        <Score n={all.length - weak.length} total={all.length} title={<p className="score-title" role="status">{t(weak.length ? "cards.good" : "cards.all_known")}</p>}>
          <p>{t("cards.known", { known: all.length - weak.length, total: all.length })} {weak.length ? (weak.length === 1 ? t("cards.need_one") : t("cards.need", { n: weak.length })) : data.study.quiz.length > 0 && t("cards.fresh")}</p>
        </Score>
        {weak.length > 0 && <WeakList items={weak.map((c) => c.front)} lang={lang} />}
        <p className="practice-note">{t("cards.come_back")}</p>
        <button type="button" className="link-btn" onClick={() => start(cardOrder(deck, rows, Date.now()))}>{t("cards.restart")}</button>
      </PracticeFrame>
    );
  }

  const page = pageOf(data.content, card.paragraphIds);
  return (
    <PracticeFrame
      title={t("tile.flashcards")}
      chapterId={chapterId}
      at={i}
      total={order.length}
      onClose={closeTool}
      foot={
        <RecallFoot flipped={flipped} onFlip={() => setFlipped(true)} onRate={(e) => void rate(e)} prev={prev} four={!!app.profile.prefs.fourChoices} card={rows.get(itemId("card", card.id))?.card} opts={opts} uiLang={app.profile.uiLang} />
      }
    >
      <p className="sr-only">{t("cards.progress", { n: i + 1, total: order.length })}</p>
      {resumed > 0 && (
        <p className="practice-note">
          {t("practice.resume_card", { n: resumed })}
          <button type="button" className="link-btn" onClick={() => start(cardOrder(deck, rows, Date.now()))}>{t("practice.from_start")}</button>
        </p>
      )}
      <FlipCard
        id={`${i}`}
        flipped={flipped}
        onFlip={() => setFlipped((f) => !f)}
        onSwipe={(known) => void rate(known ? "good" : "again")}
        lang={lang}
        left={order.length - i - 1}
        tag={page && t("page.book", { p: page.label })}
        front={<CardFront card={card} term={card.termId ? data.terms.get(card.termId) : undefined} lang={lang} />}
        back={<>
          <p>{card.back}</p>
          {card.paragraphIds.length > 0 && <button type="button" className="link-btn face-foot" onClick={() => peek(card.paragraphIds)}>{fromLabel(data.content, card.paragraphIds)}</button>}
        </>}
      />
    </PracticeFrame>
  );
}

/** What needs another look. */
export const WeakList = ({ items, lang }: { items: string[]; lang?: string }) => (
  <ul className="list" lang={lang}>
    {items.map((x) => <li key={x}><div className="item"><b className="grow">{x}</b><span className="mark warn"><Icon name="again" size={18} /></span></div></li>)}
  </ul>
);

/** Due cards (oldest first), then new cards in pack order, then cards not yet due (soonest first). */
export function cardOrder(cards: Flashcard[], rows: Map<string, ReviewRow>, now: number): Flashcard[] {
  const r = (c: Flashcard) => rows.get(itemId("card", c.id));
  const due = cards.filter((c) => r(c) && r(c)!.due <= now).sort((a, b) => r(a)!.due - r(b)!.due);
  const fresh = cards.filter((c) => !r(c));
  const later = cards.filter((c) => r(c) && r(c)!.due > now).sort((a, b) => r(a)!.due - r(b)!.due);
  return [...due, ...fresh, ...later];
}
