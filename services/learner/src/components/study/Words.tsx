import { useEffect, useState } from "react";
import { speak } from "../../audio/AudioProvider";
import { db, updateProgress } from "../../db/db";
import { t } from "../../i18n";
import { knownSilent } from "../../lib/tts";
import { wordsToPractise } from "../../lib/words";
import { noteWord } from "../../state/activity";
import { useChapter } from "../../state/chapter";
import { useLive } from "../../state/hooks";
import { parseHash } from "../../state/router";
import { recordEvent, syncNow } from "../../sync/outbox";
import { Dialog } from "../Dialog";
import { Icon } from "../Icon";

type WordFilter = "all" | "saved" | "practise";
const FILTERS: { id: WordFilter; label: string }[] = [
  { id: "all", label: "words.all" },
  { id: "saved", label: "words.saved" },
  { id: "practise", label: "words.practise_tab" },
];

/** The chapter's words (plan phase 6, UI §6.5): find one, save it with the star, open it, practise the saved ones. */
export default function Words() {
  const { data, peek, openTool } = useChapter();
  const lang = data.content.targetLanguage;
  const chapterId = data.pack.chapterId;
  const terms = data.glossary.terms;
  const progress = useLive(() => db.progress.get(chapterId), [chapterId], undefined);
  const saved = new Set(progress?.savedWords ?? []);
  const practise = wordsToPractise(terms, data.study.flashcards, data.study.quiz, progress);
  const [filter, setFilter] = useState<WordFilter>("all");
  const [query, setQuery] = useState("");
  const [openId, setOpenId] = useState<string | null>(null);

  // "See all key words" from a word in the text arrives at that word.
  useEffect(() => {
    const wanted = parseHash(window.location.hash).term;
    if (!wanted) return;
    const row = document.getElementById(`word-${wanted}`);
    row?.scrollIntoView?.({ block: "center" });
    row?.querySelector("button")?.focus({ preventScroll: true });
  }, []);

  const toggle = async (termId: string) => {
    const keep = !saved.has(termId);
    await updateProgress(chapterId, (p) => {
      p.savedWords = keep ? [...new Set([...p.savedWords, termId])] : p.savedWords.filter((id) => id !== termId);
    });
    void noteWord(chapterId, termId, keep);
    if (!keep) return;
    void recordEvent("word_saved", { termId }, { classCode: data.classCode, chapterId, chapterVersion: data.pack.version });
    void syncNow(data.classCode);
  };

  /** The paragraphs that use a word, in place of its panel. */
  const where = (ids: string[]) => {
    if (history.state?.sheet) {
      window.addEventListener("popstate", () => peek(ids), { once: true });
      history.back();
    } else {
      setOpenId(null);
      peek(ids);
    }
  };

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
      <input className="words-search" type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder={t("words.search")} aria-label={t("words.search")} maxLength={80} />
      <div className="seg words-filter" role="group" aria-label={t("words.filter")}>
        {FILTERS.map((f) => (
          <button key={f.id} type="button" className="seg-btn" aria-pressed={filter === f.id} onClick={() => setFilter(f.id)}>
            {t(f.label)}
          </button>
        ))}
      </div>
      {list.length ? (
        <ul className="word-list">
          {list.map((term) => (
            <li key={term.id} id={`word-${term.id}`}>
              <button type="button" className="word-row" onClick={() => setOpenId(term.id)}>
                <b lang={lang}>{term.localized}</b>
                {term.en.toLowerCase() !== term.localized.toLowerCase() ? <small lang="en">{term.en}</small> : <small lang={lang}>{term.definition}</small>}
              </button>
              <button type="button" className="icon-btn ghost word-star" aria-pressed={saved.has(term.id)} aria-label={t("words.save", { en: term.en })} onClick={() => void toggle(term.id)}>
                <Icon name="star" size={24} />
              </button>
            </li>
          ))}
        </ul>
      ) : (
        <div className="words-empty">
          <p>{needle ? t("words.no_match", { q: query.trim() }) : t(filter === "practise" ? "words.no_practise" : "words.no_saved")}</p>
          <button type="button" className="btn ghost" onClick={() => { setFilter("all"); setQuery(""); }}>{t("words.show_all")}</button>
        </div>
      )}
      <div className="words-foot">
        <button type="button" className="btn wide" disabled={!carded} onClick={() => openTool("cards", { only: "saved" })}>
          {t("words.practise", { n: carded })}
        </button>
      </div>

      {open && (
        <Dialog sheet title={open.localized} onClose={() => setOpenId(null)}>
          <p className="muted" lang="en">
            {open.en} {open.status === "locked" ? `· ${t("term.locked")}` : ""}
          </p>
          <p lang={lang}>{open.definition}</p>
          <p lang={lang}>
            <strong>{t("mm.example")}: </strong>
            {open.example}
          </p>
          <div className="dialog-actions">
            {!knownSilent(lang) && (
              <button type="button" className="btn ghost" onClick={() => speak(open.localized, lang)}>
                <Icon name="listen" size={18} /> {t("read.listen")}
              </button>
            )}
            <button type="button" className="btn" aria-pressed={saved.has(open.id)} onClick={() => void toggle(open.id)}>
              {saved.has(open.id) ? `✓ ${t("terms.saved")}` : t("terms.save")}
            </button>
            {open.paragraphIds.length > 0 && (
              <button type="button" className="link-btn" onClick={() => where(open.paragraphIds)}>{t("words.where")}</button>
            )}
          </div>
        </Dialog>
      )}
    </div>
  );
}
