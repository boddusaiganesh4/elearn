/**
 * Study text made by the AI sometimes names paragraphs by their internal code ("look at paragraph p002"). Students never
 * see those codes anywhere else, so they are replaced before the text is shown. The pipeline now asks the model not to
 * write them; this covers chapters already published.
 */
import type { Mindmap, Qa, Study } from "./types";

const PHRASE: Record<string, string> = { en: "this part of the chapter", hi: "अध्याय का यह भाग" };
/** Hindi changes the phrase before a postposition: "अध्याय के इस भाग में", not "अध्याय का यह भाग में". */
const HI_BEFORE_POSTPOSITION = "अध्याय के इस भाग";
const HI_POSTPOSITION = /^\s*(?:में|को|से|पर|का|के|की|ने|तक)(?![\u0900-\u097F])/;

const CODE = String.raw`p\d{3}(?:\.s\d{2})?`;
const LABEL = String.raw`(?:(?:(?:the\s+)?paragraphs?|अनुच्छेद|पैराग्राफ़?)\s+)?`;
const LIST = String.raw`${CODE}(?:\s*(?:,|-|and|&|और|तथा)\s*${CODE})*`;
/** "(p002)" or "[paragraph p002, p003]": a bracket that only cites adds nothing and goes entirely. */
const CITATION = new RegExp(String.raw`\s*[([]\s*${LABEL}${LIST}\s*[)\]]`, "gi");
const MENTION = new RegExp(String.raw`${LABEL}(?<![A-Za-z0-9])${LIST}(?![A-Za-z0-9])`, "gi");

export function withoutIds(text: string, lang: string): string {
  if (!/p\d{3}/i.test(text)) return text;
  return text
    .replace(CITATION, "")
    .replace(MENTION, (found: string, at: number, whole: string) => {
      if (lang === "hi") return HI_POSTPOSITION.test(whole.slice(at + found.length)) ? HI_BEFORE_POSTPOSITION : PHRASE.hi;
      const startsSentence = /(^|[.!?]\s+)$/.test(whole.slice(0, at));
      return startsSentence ? "This part of the chapter" : PHRASE.en;
    })
    .replace(/ {2,}/g, " ")
    .replace(/ +([.,;:!?।])/g, "$1")
    .trim();
}

export function cleanStudy(study: Study, lang: string): Study {
  const c = (s: string) => withoutIds(s, lang);
  return {
    ...study,
    summary: { ...study.summary, text: c(study.summary.text) },
    flashcards: study.flashcards.map((x) => ({ ...x, front: c(x.front), back: c(x.back) })),
    quiz: study.quiz.map((q) => ({
      ...q,
      stem: c(q.stem),
      hint: c(q.hint),
      explanation: c(q.explanation),
      options: q.options.map((o) => ({ ...o, text: c(o.text), ...(o.ifChosen ? { ifChosen: c(o.ifChosen) } : {}) })),
    })),
  };
}

export function cleanQa(qa: Qa, lang: string): Qa {
  return { ...qa, items: qa.items.map((x) => ({ ...x, answer: withoutIds(x.answer, lang) })) };
}

export function cleanMindmap(mindmap: Mindmap, lang: string): Mindmap {
  return {
    ...mindmap,
    nodes: mindmap.nodes.map((n) => ({
      ...n,
      ...(n.definition ? { definition: withoutIds(n.definition, lang) } : {}),
      ...(n.example ? { example: withoutIds(n.example, lang) } : {}),
    })),
  };
}
