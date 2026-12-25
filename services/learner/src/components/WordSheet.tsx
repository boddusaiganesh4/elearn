/** A word of the chapter: what it means, how it is used, hearing it and saving it. Used in Read and in Words. */
import { knownSilent } from "../lib/tts";
import { speak } from "../audio/AudioProvider";
import { db, updateProgress } from "../db/db";
import { t } from "../i18n";
import type { GlossaryTerm } from "../lib/types";
import { noteWord } from "../state/activity";
import { useChapter } from "../state/chapter";
import { useLive } from "../state/hooks";
import { recordEvent, syncNow } from "../sync/outbox";
import { Dialog } from "./Dialog";
import { Icon } from "./Icon";

/** The saved words of the open chapter, and a way to add or remove one. */
export function useSavedWords(): { saved: Set<string>; toggle: (id: string) => Promise<void> } {
  const { data } = useChapter();
  const { chapterId, version } = data.pack;
  const progress = useLive(() => db.progress.get(chapterId), [chapterId], undefined);
  const saved = new Set(progress?.savedWords ?? []);
  const toggle = async (termId: string) => {
    const keep = !saved.has(termId);
    await updateProgress(chapterId, (p) => {
      p.savedWords = keep ? [...new Set([...p.savedWords, termId])] : p.savedWords.filter((id) => id !== termId);
    });
    void noteWord(chapterId, termId, keep);
    if (!keep) return;
    void recordEvent("word_saved", { termId }, { classCode: data.classCode, chapterId, chapterVersion: version });
    void syncNow(data.classCode);
  };
  return { saved, toggle };
}

export function WordSheet({ term, trigger, onClose }: { term: GlossaryTerm; trigger?: HTMLElement | null; onClose: () => void }) {
  const { data, peek } = useChapter();
  const { saved, toggle } = useSavedWords();
  const lang = data.content.targetLanguage;
  const kept = saved.has(term.id);
  /** The paragraphs that use the word, in place of this panel. */
  const uses = () => {
    if (history.state?.sheet) {
      window.addEventListener("popstate", () => peek(term.paragraphIds), { once: true });
      history.back();
    } else {
      onClose();
      peek(term.paragraphIds);
    }
  };
  const about = [lang === "en" ? "" : term.en, term.status === "locked" ? t("term.locked") : ""].filter(Boolean).join(" · ");
  return (
    <Dialog sheet title={term.localized} trigger={trigger} onClose={onClose}>
      {about && <p className="muted small" lang="en">{about}</p>}
      <p lang={lang}>{term.definition}</p>
      {term.example && <p className="quote" lang={lang}>{term.example}</p>}
      <div className="pair">
        {!knownSilent(lang) && (
          <button type="button" className="btn tonal" onClick={() => speak(term.localized, lang)}><Icon name="listen" /> {t("read.listen")}</button>
        )}
        <button type="button" className="btn" aria-pressed={kept} onClick={() => void toggle(term.id)}><Icon name={kept ? "check" : "star"} /> {t(kept ? "terms.saved" : "terms.save")}</button>
      </div>
      {term.paragraphIds.length > 0 && <button type="button" className="link-btn" onClick={uses}>{t("words.where")}</button>}
    </Dialog>
  );
}
