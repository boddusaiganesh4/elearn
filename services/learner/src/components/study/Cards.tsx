import { useState } from "react";
import { db, updateProgress } from "../../db/db";
import { t } from "../../i18n";
import { recordEvent, syncNow } from "../../sync/outbox";
import { useChapter } from "../../state/chapter";
import { useLive } from "../../state/hooks";
import { Cites, Markup } from "../Markup";

export function Flashcards() {
  const { data } = useChapter();
  const cards = data.study.flashcards;
  const lang = data.content.targetLanguage;
  const [i, setI] = useState(0);
  const [flipped, setFlipped] = useState(false);
  const [done, setDone] = useState(false);
  const [again, setAgain] = useState(0);
  const ctx = { classCode: data.classCode, chapterId: data.pack.chapterId, chapterVersion: data.pack.version };
  if (!cards.length) return <p className="muted">{t("cards.none")}</p>;
  const card = cards[i];

  const rate = async (rating: "again" | "good") => {
    await updateProgress(data.pack.chapterId, (p) => {
      p.flashRatings[card.id] = rating;
    });
    void recordEvent("flashcard_reviewed", { cardId: card.id, rating }, ctx);
    void syncNow(data.classCode);
    if (rating === "again") setAgain((n) => n + 1);
    if (i + 1 >= cards.length) setDone(true);
    else {
      setI(i + 1);
      setFlipped(false);
    }
  };

  if (done) {
    return (
      <div className="card">
        <h3>{t("cards.finished")}</h3>
        <p role="status">{t("cards.summary", { again, total: cards.length })}</p>
        <button type="button" className="btn" onClick={() => { setDone(false); setI(0); setFlipped(false); setAgain(0); }}>
          {t("cards.restart")}
        </button>
      </div>
    );
  }

  return (
    <div className="flash">
      <p className="muted small">{t("cards.progress", { n: i + 1, total: cards.length })}</p>
      <div className="card flashcard" lang={lang}>
        <p className="flash-side">{flipped ? t("cards.back") : t("cards.front")}</p>
        <p className="flash-text" aria-live="polite">{flipped ? card.back : card.front}</p>
        {flipped && <Cites ids={card.paragraphIds} />}
      </div>
      <div className="row">
        <button type="button" className="btn ghost" aria-pressed={flipped} onClick={() => setFlipped((f) => !f)}>
          {flipped ? t("cards.hide") : t("cards.flip")}
        </button>
        {flipped && (
          <>
            <button type="button" className="btn" onClick={() => void rate("good")}>
              {t("cards.got")}
            </button>
            <button type="button" className="btn ghost" onClick={() => void rate("again")}>
              {t("cards.again")}
            </button>
          </>
        )}
      </div>
    </div>
  );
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
