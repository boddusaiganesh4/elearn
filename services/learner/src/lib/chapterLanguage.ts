/**
 * The language a chapter is read in. It follows the app language; a student can pick another for one chapter. A chapter
 * has the class language, English where the teacher checked it, and one media/lang.<code>.json for each language the
 * teacher added and approved.
 *
 * Another language makes a copy of the chapter with the same ids, so every screen keeps working as it is and progress,
 * saved words and the quiz place are shared between the languages.
 */
import { isLang, LANG_NAMES, LANGS } from "../i18n";
import type { Content, Glossary, GlossaryTerm, Manifest, Mindmap, Qa, Study } from "./types";

export interface ChapterText {
  content: Content;
  glossary: Glossary;
  study: Study;
  mindmap: Mindmap;
  qa: Qa;
}

/** media/lang.<code>.json: the chapter's text in one more language, matched by id. */
export interface LanguageFile {
  language: string;
  title: string;
  content: {
    sentences?: { id: string; standard: string; simple: string }[];
    pages?: { n: number; title: string }[];
    figures?: { id: string; alt: string; longDescription: string }[];
    equations?: { id: string; spoken: string[] }[];
  };
  study: NonNullable<Study["english"]>;
  glossary: { terms: { id: string; localized: string; definition?: string; example?: string }[] };
  mindmap: NonNullable<Mindmap["english"]>;
  qa: NonNullable<Qa["english"]>;
}

export const languageFilePath = (code: string): string => `media/lang.${code}.json`;

export const hasEnglish = (content: Content): boolean => content.targetLanguage !== "en" && !!content.english;

/** The languages the teacher added to this copy of the chapter. */
export const addedLanguages = (manifest: Manifest): string[] =>
  manifest.files.flatMap((f) => /^media\/lang\.([a-z]{2,3})\.json$/.exec(f.path)?.[1] ?? []);

/** Every language the chapter can be read in. */
export const availableLanguages = (content: Content, added: string[]): string[] =>
  [...new Set([...(content.targetLanguage === "en" || content.english ? ["en"] : []), content.targetLanguage, ...added])];

/** What the student wants: the language picked for this chapter, else the app language. */
export const wantedLanguage = (override: string | undefined, appLanguage: string, classLanguage: string): string =>
  override === "class" ? classLanguage : (override ?? appLanguage);

/** What the chapter opens in: the wanted language if it has it, else English, else the class language. */
export function readingLanguage(available: string[], wanted: string, classLanguage: string): string {
  if (available.includes(wanted)) return wanted;
  return available.includes("en") ? "en" : classLanguage;
}

/** The app's languages and the class language, for the picker. */
export const pickerLanguages = (classLanguage: string): string[] => [...new Set<string>([...LANGS, classLanguage])];

/** A language by its own name ("हिन्दी"), which is how students look for it. */
export function languageName(code: string): string {
  if (isLang(code)) return LANG_NAMES[code];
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

/** The chapter in a language the teacher added. */
export function inAdded({ content, glossary, study, mindmap, qa }: ChapterText, file: LanguageFile): ChapterText {
  const sentences = byId(file.content.sentences);
  const equations = byId(file.content.equations);
  const figures = byId(file.content.figures);
  const pages = new Map((file.content.pages ?? []).map((p) => [p.n, p.title]));
  const quiz = byId(file.study.quiz);
  return {
    content: {
      ...content,
      targetLanguage: file.language,
      title: { source: content.title.source, target: file.title },
      paragraphs: content.paragraphs.map((p) => ({
        ...p,
        sentences: p.sentences.map((s) => {
          const found = sentences.get(s.id);
          return found ? { ...s, standard: found.standard, simple: found.simple } : s;
        }),
      })),
      equations: content.equations?.map((e) => ({ ...e, spoken: equations.get(e.id)?.spoken ?? e.spoken })),
      figures: content.figures?.map((f) => ({ ...f, ...figures.get(f.id) })),
      pages: content.pages?.map((p) => ({ ...p, title: pages.get(p.n) ?? p.title })),
    },
    glossary: { ...glossary, terms: merge(glossary.terms, file.glossary.terms) },
    study: {
      ...study,
      summary: { ...study.summary, ...file.study.summary },
      flashcards: merge(study.flashcards, file.study.flashcards),
      quiz: study.quiz.map((q) => {
        const found = quiz.get(q.id);
        if (!found) return q;
        const options = byId(found.options);
        return { ...q, stem: found.stem, hint: found.hint, explanation: found.explanation, options: q.options.map((o) => ({ ...o, ...options.get(o.id) })) };
      }),
      workedExamples: study.workedExamples && merge(study.workedExamples, file.study.workedExamples),
      comparisonTables: study.comparisonTables && merge(study.comparisonTables, file.study.comparisonTables),
    },
    mindmap: { ...mindmap, nodes: merge(mindmap.nodes, file.mindmap.nodes) },
    qa: { ...qa, items: merge(qa.items, file.qa.items) },
  };
}

/** The chapter in `code`: itself for the class language, its English, or the added language's file. */
export function inLanguage(text: ChapterText, code: string, file?: LanguageFile): ChapterText {
  if (code === text.content.targetLanguage) return text;
  if (code === "en") return inEnglish(text);
  return file ? inAdded(text, file) : text;
}
