import { useEffect, useMemo, useRef, useState } from "react";
import { db, updateProgress, type Ease, type ReviewRow } from "../../db/db";
import { t } from "../../i18n";
import { recordEvent, syncNow } from "../../sync/outbox";
import { useChapter } from "../../state/chapter";
import { go, useLive } from "../../state/hooks";
import { useApp } from "../../state/app";
import { rateItem } from "../../state/reviews";
import { itemId, type SrsOptions } from "../../lib/srs";
import type { Flashcard } from "../../lib/types";
import { Ratings } from "./Ratings";
import { Cites, Markup } from "../Markup";

/** Flashcards for one chapter, scheduled by FSRS (plan 6.1): due cards first, then new ones, then the rest for extra practice. */
export function Flashcards() {
  const { data } = useChapter();
  const app = useApp();
  const opts: SrsOptions = useMemo(() => ({ short: !!app.profile.prefs.srsShort }), [app.profile.prefs.srsShort]);
  const chapterId = data.pack.chapterId;
  const lang = data.content.targetLanguage;
  const [order, setOrder] = useState<Flashcard[] | null>(null);
  const [rows, setRows] = useState<Map<string, ReviewRow>>(new Map());
  const [i, setI] = useState(0);
  const [flipped, setFlipped] = useState(false);
  const [again, setAgain] = useState(0);
  const ratings = useRef<HTMLDivElement>(null);
  const ctx = { classCode: data.classCode, chapterId, chapterVersion: data.pack.version };

  useEffect(() => {
    let live = true;
    void db.reviews.where("chapterId").equals(chapterId).toArray().then((all) => {
      if (!live) return;
      const byId = new Map(all.map((r) => [r.itemId, r]));
      setRows(byId);
      setOrder(cardOrder(data.study.flashcards, byId, Date.now()));
    });
    return () => {
      live = false;
    };
  }, [chapterId, data.study.flashcards]);

  useEffect(() => {
    if (flipped) ratings.current?.querySelector<HTMLButtonElement>('[data-ease="good"]')?.focus();
  }, [flipped]);

  if (!data.study.flashcards.length) return <p className="muted">{t("cards.none")}</p>;
  if (!order) return <p className="muted" role="status">{t("common.loading")}</p>;
  const done = i >= order.length;
  const card = order[i];

  const rate = async (ease: Ease) => {
    const row = await rateItem(chapterId, "card", card.id, ease, opts);
    setRows((m) => new Map(m).set(row.itemId, row));
    await updateProgress(chapterId, (p) => {
      p.flashRatings[card.id] = ease;
    });
    void recordEvent("flashcard_reviewed", { cardId: card.id, rating: ease }, ctx);
    void syncNow(data.classCode);
    if (ease === "again") setAgain((n) => n + 1);
    setI(i + 1);
    setFlipped(false);
  };

  if (done) {
    return (
      <div className="card">
        <h3>{t("cards.finished")}</h3>
        <p role="status">{t("cards.summary", { again, total: order.length })}</p>
        <p className="muted small">{t("cards.scheduled")}</p>
        <div className="row">
          <button type="button" className="btn" onClick={() => go("/review")}>{t("cards.review_all")}</button>
          <button type="button" className="btn ghost" onClick={() => { setOrder(cardOrder(data.study.flashcards, rows, Date.now())); setI(0); setFlipped(false); setAgain(0); }}>
            {t("cards.restart")}
          </button>
        </div>
      </div>
    );
  }

  const row = rows.get(itemId("card", card.id));
  const isDue = !row || row.due <= Date.now();
  return (
    <div className="flash">
      <p className="muted small">
        {t("cards.progress", { n: i + 1, total: order.length })} · {row ? (isDue ? t("cards.due") : t("cards.extra")) : t("cards.new")}
      </p>
      <div className="card flashcard" lang={lang}>
        <p className="flash-side">{flipped ? t("cards.back") : t("cards.front")}</p>
        <p className="flash-text" aria-live="polite">{flipped ? card.back : card.front}</p>
        {flipped && <Cites ids={card.paragraphIds} />}
      </div>
      <div className="row">
        <button type="button" className="btn ghost" aria-pressed={flipped} onClick={() => setFlipped((f) => !f)}>
          {flipped ? t("cards.hide") : t("cards.flip")}
        </button>
      </div>
      {flipped && <Ratings ref={ratings} prev={row?.card} opts={opts} onRate={(e) => void rate(e)} uiLang={app.profile.uiLang} />}
    </div>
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
  const { data } = useChapter();
  const lang = data.content.targetLanguage;
  const { summary, workedExamples = [], comparisonTables = [] } = data.study;
  return (
    <div className="summary">
      <section className="card">
        <h3>{t("summary.title")}</h3>
        <p>
          <Markup text={summary.text} lang={lang} />
        </p>
        <Cites ids={summary.paragraphIds} />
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
          <Cites ids={w.paragraphIds} />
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
          <Cites ids={c.paragraphIds} />
        </section>
      ))}
    </div>
  );
}
