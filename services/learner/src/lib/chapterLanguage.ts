/**
 * The language of the lesson (plan phase 9, UI §6.8), separate from the language of buttons and menus. English is the
 * default wherever the teacher has checked it (content.english); otherwise the class language is shown.
 *
 * Choosing English makes an English copy of the chapter with the same ids, so every screen keeps working as it is and
 * progress, saved words and the quiz place are shared between the two languages.
 */
import type { Content, Glossary, GlossaryTerm, Mindmap, Qa, Study } from "./types";

export type ChapterLanguage = "en" | "class";

export interface ChapterText {
  content: Content;
  glossary: Glossary;
  study: Study;
  mindmap: Mindmap;
  qa: Qa;
}

export const hasEnglish = (content: Content): boolean => content.targetLanguage !== "en" && !!content.english;

/** What the student chose for this chapter, else what Settings says for chapters, else English. */
export const chosenLanguage = (chapter: ChapterLanguage | undefined, fallback: ChapterLanguage | undefined): ChapterLanguage =>
  chapter ?? fallback ?? "en";

export const readsEnglish = (content: Content, chapter: ChapterLanguage | undefined, fallback: ChapterLanguage | undefined): boolean =>
  hasEnglish(content) && chosenLanguage(chapter, fallback) === "en";

/** A language by its own name ("हिन्दी"), which is how students look for it. */
export function languageName(code: string): string {
  try {
    const name = new Intl.DisplayNames([code], { type: "language" }).of(code);
    return name ? name.charAt(0).toLocaleUpperCase(code) + name.slice(1) : code;
  } catch {
    return code;
  }
}

const byId = <T extends { id: string }>(items: T[] | undefined) => new Map((items ?? []).map((x) => [x.id, x]));
const merge = <T extends { id: string }>(items: T[], english: { id: string }[] | undefined): T[] => {
  const found = byId(english);
  return items.map((x) => ({ ...x, ...found.get(x.id) }));
};

/** Glossary words in the English text become tappable, like the marked words of the class language. */
function marker(terms: GlossaryTerm[]): (text: string) => string {
  const words = terms.filter((x) => x.en.trim()).sort((a, b) => b.en.length - a.en.length);
  if (!words.length) return (text) => text;
  const ids = new Map(words.map((x) => [x.en.toLowerCase(), x.id]));
  const escaped = words.map((x) => x.en.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"));
  const found = new RegExp(`(?<![A-Za-z0-9])(${escaped.join("|")})((?:e?s)?)(?![A-Za-z0-9])`, "gi");
  return (text) => text.replace(found, (whole, word: string) => `[[${ids.get(word.toLowerCase())}|${whole}]]`);
}

export function inEnglish({ content, glossary, study, mindmap, qa }: ChapterText): ChapterText {
  const marked = marker(glossary.terms);
  const equations = byId(content.english?.equations);
  const figures = byId(content.english?.figures);
  const pages = new Map((content.english?.pages ?? []).map((p) => [p.n, p.title]));
  const quiz = byId(study.english?.quiz);
  return {
    content: {
      ...content,
      targetLanguage: "en",
      title: { source: content.title.source, target: content.title.source },
      paragraphs: content.paragraphs.map((p) => ({
        ...p,
        sentences: p.sentences.map((s) => ({ ...s, standard: marked(s.source), simple: marked(s.sourceSimple ?? s.source) })),
      })),
      equations: content.equations?.map((e) => ({ ...e, spoken: equations.get(e.id)?.spoken ?? e.spoken })),
      figures: content.figures?.map((f) => ({ ...f, ...figures.get(f.id) })),
      pages: content.pages?.map((p) => ({ ...p, title: pages.get(p.n) ?? p.title })),
    },
    // In English the word shown and the English word are the same.
    glossary: { ...glossary, terms: merge(glossary.terms, glossary.english?.terms).map((x) => ({ ...x, localized: x.en })) },
    study: {
      ...study,
      summary: { ...study.summary, text: marked(study.english?.summary.text ?? study.summary.text) },
      flashcards: merge(study.flashcards, study.english?.flashcards),
      quiz: study.quiz.map((q) => {
        const e = quiz.get(q.id);
        if (!e) return q;
        const options = byId(e.options);
        return { ...q, stem: e.stem, hint: e.hint, explanation: e.explanation, options: q.options.map((o) => ({ ...o, ...options.get(o.id) })) };
      }),
      workedExamples: study.workedExamples && merge(study.workedExamples, study.english?.workedExamples),
      comparisonTables: study.comparisonTables && merge(study.comparisonTables, study.english?.comparisonTables),
    },
    mindmap: { ...mindmap, nodes: merge(mindmap.nodes, mindmap.english?.nodes) },
    qa: { ...qa, items: merge(qa.items, qa.english?.items) },
  };
}

/** "हिन्दी" or "Hindi": the language's own name in the app's language. Falls back to the code. */
export function languageIn(code: string, uiLang: string): string {
  try {
    return new Intl.DisplayNames([uiLang], { type: "language" }).of(code) ?? code;
  } catch {
    return code;
  }
}
