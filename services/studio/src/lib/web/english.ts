import type { Draft } from "@/lib/types";

/**
 * The draft as an English reader sees it (the studio's English switch). Study material, glossary definitions and Q&A are replaced by
 * the pipeline's English versions, matched by id. An item with no English version is left out (never shown in the wrong language) and
 * counted, so the screen can say so. `available` is false when the draft has no English at all (made before this existed, or switched off).
 */
export function withEnglish(draft: Draft): { view: Draft; available: boolean; hidden: number } {
  const en = draft.english;
  if (!en) return { view: draft, available: false, hidden: 0 };
  let hidden = 0;
  const pick = <S extends { id: string }, E extends { id: string }, R>(items: S[], english: E[] | undefined, make: (s: S, e: E) => R): R[] => {
    const by = new Map((english ?? []).map((e) => [e.id, e]));
    const out: R[] = [];
    for (const s of items) {
      const e = by.get(s.id);
      if (e) out.push(make(s, e)); else hidden++;
    }
    return out;
  };
  const view: Draft = {
    ...draft,
    content: { ...draft.content, targetLanguage: "en", ...(draft.content.pages
      ? { pages: draft.content.pages.map((p) => ({ ...p, title: en.pages?.find((x) => x.n === p.n)?.title ?? "" })) } : {}) },
    glossary: { ...draft.glossary, terms: draft.glossary.terms.map((g) => {
      const e = en.glossary?.find((x) => x.id === g.id);
      if (!e && g.definition) hidden++;
      return e ? { ...g, definition: e.definition, example: e.example ?? "" } : { ...g, definition: "", example: "" };
    }) },
    study: {
      ...draft.study,
      summary: { ...draft.study.summary, text: en.summary?.text ?? "" },
      flashcards: pick(draft.study.flashcards, en.flashcards, (s, e) => ({ ...s, front: e.front, back: e.back })),
      quiz: pick(draft.study.quiz, en.quiz, (s, e) => ({
        ...s, stem: e.stem, hint: e.hint, explanation: e.explanation,
        options: s.options.map((o) => { const x = e.options.find((y) => y.id === o.id); return x ? { ...o, text: x.text, ifChosen: x.ifChosen } : o; }),
      })),
      workedExamples: pick(draft.study.workedExamples ?? [], en.workedExamples, (s, e) => ({ ...s, title: e.title, steps: e.steps })),
      comparisonTables: pick(draft.study.comparisonTables ?? [], en.comparisonTables, (s, e) => ({ ...s, title: e.title, columns: e.columns, rows: e.rows })),
    },
    qa: { ...draft.qa, items: pick(draft.qa.items, en.qa, (s, e) => ({ ...s, questions: e.questions, answer: e.answer })) },
    // Titles and names fall back to nothing rather than to the class language.
    mindmap: { ...draft.mindmap, nodes: draft.mindmap.nodes.map((n) => {
      const e = en.mindmap?.find((x) => x.id === n.id);
      return { ...n, label: e?.label ?? "", definition: e?.definition, example: e?.example };
    }) },
  };
  if (!en.summary) hidden++;
  return { view, available: true, hidden };
}
