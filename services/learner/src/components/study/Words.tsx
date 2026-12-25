import { useState } from "react";
import { db } from "../../db/db";
import { t } from "../../i18n";
import { wordsToPractise } from "../../lib/words";
import { useChapter } from "../../state/chapter";
import { useLive } from "../../state/hooks";
import { Icon } from "../Icon";
import { useSavedWords, WordSheet } from "../WordSheet";

type WordFilter = "all" | "saved" | "practise";
const FILTERS: { id: WordFilter; label: string }[] = [
  { id: "all", label: "words.all" },
  { id: "saved", label: "words.saved" },
  { id: "practise", label: "words.practise_tab" },
];

/** The chapter's words (plan phase 6, UI §6.5): find one, save it with the star, open it, practise the saved ones. */
export default function Words() {
  const { data, openTool } = useChapter();
  const lang = data.content.targetLanguage;
  const chapterId = data.pack.chapterId;
  const terms = data.glossary.terms;
  const progress = useLive(() => db.progress.get(chapterId), [chapterId], undefined);
  const { saved, toggle } = useSavedWords();
  const practise = wordsToPractise(terms, data.study.flashcards, data.study.quiz, progress);
  const [filter, setFilter] = useState<WordFilter>("all");
  const [query, setQuery] = useState("");
  const [openId, setOpenId] = useState<string | null>(null);

  const needle = query.trim().toLowerCase();
  const list = terms.filter(
    (x) =>
      (filter === "all" || (filter === "saved" ? saved : practise).has(x.id)) &&
      (!needle || x.localized.toLowerCase().includes(needle) || x.en.toLowerCase().includes(needle)),
  );
  /** Saved words that have a flashcard: what "Practise my words" runs through. */
  const carded = new Set(data.study.flashcards.filter((c) => c.termId && saved.has(c.termId)).map((c) => c.termId)).size;
  const open = terms.find((x) => x.id === openId);

  return (
    <div className="words">
      <input type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder={t("words.search")} aria-label={t("words.search")} maxLength={80} />
      <div className="seg words-filter" role="group" aria-label={t("words.filter")}>
        {FILTERS.map((f) => (
          <button key={f.id} type="button" className="seg-btn" aria-pressed={filter === f.id} onClick={() => setFilter(f.id)}>
            {t(f.label)}
          </button>
        ))}
      </div>
      {list.length ? (
        <ul className="list">
          {list.map((term) => (
            <li key={term.id} className="word">
              <button type="button" className="item" onClick={() => setOpenId(term.id)}>
                <span className="grow">
                  <b lang={lang}>{term.localized}</b>
                  {term.en.toLowerCase() !== term.localized.toLowerCase() ? <small lang="en">{term.en}</small> : <small lang={lang}>{term.definition}</small>}
                </span>
              </button>
              <button type="button" className="icon-btn ghost word-star" aria-pressed={saved.has(term.id)} aria-label={t("words.save", { en: term.en })} onClick={() => void toggle(term.id)}>
                <Icon name="star" size={26} />
              </button>
            </li>
          ))}
        </ul>
      ) : (
        <div className="empty">
          <span className="read-tick"><Icon name="star" size={40} /></span>
          <p>{needle ? t("words.no_match", { q: query.trim() }) : t(filter === "practise" ? "words.no_practise" : "words.no_saved")}</p>
          <button type="button" className="btn" onClick={() => { setFilter("all"); setQuery(""); }}>{t("words.show_all")}</button>
        </div>
      )}
      <div className="tool-foot">
        <button type="button" className="btn" disabled={!carded} onClick={() => openTool("cards", { only: "saved" })}>
          {t("words.practise", { n: carded })}
        </button>
      </div>

      {open && <WordSheet term={open} onClose={() => setOpenId(null)} />}
    </div>
  );
}
