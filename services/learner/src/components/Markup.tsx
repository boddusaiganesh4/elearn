import { Fragment, type ReactNode } from "react";
import { t } from "../i18n";
import { shortId } from "../lib/shortId";
import { useChapter } from "../state/chapter";

const MARKER = /\[\[([a-z0-9-]+)\|([^\]]*)\]\]/g;

export interface MarkupProps {
  text: string;
  lang: string;
  /** Ladder level 0 to 3 (English help). */
  ladder?: number;
  /** Tracks which terms already showed their English word in this paragraph. */
  seen?: Set<string>;
}

/** Turns [[termId|text]] markers into tappable glossary terms; the rest is plain text. */
export function Markup({ text, lang, ladder = 0, seen }: MarkupProps) {
  const { data, openTerm } = useChapter();
  const nodes: ReactNode[] = [];
  let last = 0;
  let n = 0;
  for (const m of text.matchAll(MARKER)) {
    const [whole, termId, display] = m;
    const start = m.index ?? 0;
    if (start > last) nodes.push(<Fragment key={`t${n++}`}>{text.slice(last, start)}</Fragment>);
    const term = data.terms.get(termId);
    const locked = term?.status === "locked";
    const first = !seen?.has(termId);
    if (first) seen?.add(termId);
    const english = term?.en ?? "";
    const help = !!term && lang !== "en"; // "English help" has nothing to add to English
    const showEn = help && (ladder === 1 || ladder === 2 || (locked && first));
    const englishFirst = help && ladder === 2;
    nodes.push(
      <button
        key={`b${n++}`}
        type="button"
        className="term"
        lang={lang}
        aria-haspopup="dialog"
        onClick={(e) => openTerm(termId, e.currentTarget)}
      >
        {englishFirst ? <span lang="en">{english}</span> : display}
        {showEn && (
          <span className="term-alt">
            {" ("}
            {englishFirst ? <span lang={lang}>{display}</span> : <span lang="en">{english}</span>}
            {")"}
          </span>
        )}
        <span className="sr-only">, {t("term.open")}</span>
      </button>,
    );
    last = start + whole.length;
  }
  if (last < text.length) nodes.push(<Fragment key={`t${n++}`}>{text.slice(last)}</Fragment>);
  return <span lang={lang}>{nodes}</span>;
}

/** `open` replaces the jump to the reader, for screens that must keep their place. */
export function Cites({ ids, open }: { ids: string[]; open?: (id: string) => void }) {
  const { openParagraph } = useChapter();
  if (!ids.length) return null;
  return (
    <span className="cites" role="group" aria-label={t("cite.group")}>
      {ids.map((id, i) => (
        <button key={id} type="button" className="chip cite" onClick={() => (open ?? openParagraph)(id)} aria-label={t("cite.label", { n: i + 1, id: shortId(id) })}>
          {i + 1}
        </button>
      ))}
    </span>
  );
}

/** Ladder level 3: English source text where only glossary terms become tappable local-language tooltips. */
export function SourceTerms({ text }: { text: string }) {
  const { data, openTerm } = useChapter();
  const terms = [...data.terms.values()].filter((x) => x.en);
  if (!terms.length) return <>{text}</>;
  const escaped = terms.map((x) => x.en.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"));
  const re = new RegExp(`(${escaped.join("|")})`, "gi");
  return (
    <>
      {text.split(re).map((part, i) => {
        const term = terms.find((x) => x.en.toLowerCase() === part.toLowerCase());
        if (!term || i % 2 === 0) return <Fragment key={i}>{part}</Fragment>;
        return (
          <button key={i} type="button" className="term" onClick={(e) => openTerm(term.id, e.currentTarget)} title={term.localized}>
            {part}
            <span className="term-alt" lang={data.content.targetLanguage}>
              {" ("}
              {term.localized}
              {")"}
            </span>
          </button>
        );
      })}
    </>
  );
}
