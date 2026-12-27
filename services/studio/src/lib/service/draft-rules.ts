import type { FieldError } from "@/lib/schemas";
import type { OpenItem } from "@/lib/lesson";
import type { Draft, Flag } from "@/lib/types";

/** Pure rules for saving and approving a draft. No I/O, so they are unit-tested directly. */

const BLOCKING: Flag["kind"][] = ["number_mismatch", "equation_mismatch", "missing_citation", "page_check"];
const MARKER = /\[\[([a-z0-9]+(?:-[a-z0-9]+)*)\|[^\]]*\]\]/g;

export function paragraphIdSet(d: Draft): Set<string> {
  return new Set(d.content.paragraphs.map((p) => p.id));
}

/**
 * Source text, ids, chapterId and paragraph structure must never change (v1: no merge or split). One exception: in a chapter
 * made page by page the "source" is the AI's English explanation, not the book's words, so the teacher may correct it.
 * The pages themselves (number, picture, Explain/Short/Skip) change only when a page is made again.
 */
export function immutableErrors(prev: Draft, next: Draft): FieldError[] {
  const errs: FieldError[] = [];
  const same = (path: string, a: unknown, b: unknown) => {
    if (a !== b) errs.push({ path, message: "cannot be changed" });
  };
  same("/chapterId", prev.chapterId, next.chapterId);
  same("/draftId", prev.draftId, next.draftId);
  same("/content/chapterId", prev.chapterId, next.content.chapterId);
  same("/content/targetLanguage", prev.content.targetLanguage, next.content.targetLanguage);
  same("/content/title/source", prev.content.title.source, next.content.title.source);
  const explained = !!prev.content.pages;
  const pa = prev.content.pages ?? [];
  const pb = next.content.pages ?? [];
  if (pa.length !== pb.length) errs.push({ path: "/content/pages", message: "pages cannot be added or removed" });
  else {
    pa.forEach((p, i) => {
      for (const key of ["n", "label", "mode", "reason", "image"] as const) same(`/content/pages/${i}/${key}`, p[key], pb[i][key]);
    });
  }
  const a = prev.content.paragraphs;
  const b = next.content.paragraphs;
  if (a.length !== b.length || a.some((p, i) => p.id !== b[i].id)) {
    errs.push({ path: "/content/paragraphs", message: "paragraph ids cannot be added, removed, merged, split or reordered" });
    return errs;
  }
  a.forEach((p, i) => {
    const q = b[i];
    same(`/content/paragraphs/${i}/page`, p.page, q.page);
    same(`/content/paragraphs/${i}/equationId`, p.equationId, q.equationId);
    same(`/content/paragraphs/${i}/figureId`, p.figureId, q.figureId);
    if (p.sentences.length !== q.sentences.length || p.sentences.some((s, j) => s.id !== q.sentences[j].id)) {
      errs.push({ path: `/content/paragraphs/${i}/sentences`, message: "sentence ids cannot be added, removed or reordered" });
      return;
    }
    if (!explained) p.sentences.forEach((s, j) => same(`/content/paragraphs/${i}/sentences/${j}/source`, s.source, q.sentences[j].source));
  });
  return errs;
}

type Cited = { path: string; paragraphIds: string[] };

function citedItems(d: Draft): Cited[] {
  const out: Cited[] = [];
  d.glossary.terms.forEach((t, i) => out.push({ path: `/glossary/terms/${i}`, paragraphIds: t.paragraphIds }));
  out.push({ path: "/study/summary", paragraphIds: d.study.summary.paragraphIds });
  d.study.flashcards.forEach((x, i) => out.push({ path: `/study/flashcards/${i}`, paragraphIds: x.paragraphIds }));
  d.study.quiz.forEach((x, i) => out.push({ path: `/study/quiz/${i}`, paragraphIds: x.paragraphIds }));
  (d.study.workedExamples ?? []).forEach((x, i) => out.push({ path: `/study/workedExamples/${i}`, paragraphIds: x.paragraphIds }));
  (d.study.comparisonTables ?? []).forEach((x, i) => out.push({ path: `/study/comparisonTables/${i}`, paragraphIds: x.paragraphIds }));
  d.mindmap.nodes.forEach((x, i) => out.push({ path: `/mindmap/nodes/${i}`, paragraphIds: x.paragraphIds }));
  d.qa.items.forEach((x, i) => out.push({ path: `/qa/items/${i}`, paragraphIds: x.paragraphIds }));
  return out;
}

/** Every citation list must be non-empty and point at real paragraphs (Ref 04, Citations). */
export function citationErrors(d: Draft): FieldError[] {
  const ids = paragraphIdSet(d);
  const errs: FieldError[] = [];
  for (const item of citedItems(d)) {
    if (!item.paragraphIds.length) errs.push({ path: `${item.path}/paragraphIds`, message: "needs at least one cited paragraph" });
    for (const id of item.paragraphIds) if (!ids.has(id)) errs.push({ path: `${item.path}/paragraphIds`, message: `${id} is not a paragraph of this chapter` });
  }
  return errs;
}

export function mindmapErrors(d: Draft): FieldError[] {
  const ids = new Set(d.mindmap.nodes.map((n) => n.id));
  const errs: FieldError[] = [];
  if (ids.size !== d.mindmap.nodes.length) errs.push({ path: "/mindmap/nodes", message: "node ids must be unique" });
  d.mindmap.nodes.forEach((n, i) => {
    if (n.parentId !== null && !ids.has(n.parentId)) errs.push({ path: `/mindmap/nodes/${i}/parentId`, message: "parent node does not exist" });
  });
  return errs;
}

/** Glossary markers [[termId|text]] must name a term in glossary.json. */
export function markerErrors(d: Draft): FieldError[] {
  const terms = new Set(d.glossary.terms.map((t) => t.id));
  const errs: FieldError[] = [];
  const scan = (path: string, text: string) => {
    for (const m of text.matchAll(MARKER)) if (!terms.has(m[1])) errs.push({ path, message: `glossary term ${m[1]} does not exist` });
  };
  d.content.paragraphs.forEach((p, i) =>
    p.sentences.forEach((s, j) => {
      scan(`/content/paragraphs/${i}/sentences/${j}/standard`, s.standard);
      scan(`/content/paragraphs/${i}/sentences/${j}/simple`, s.simple);
    }),
  );
  scan("/study/summary/text", d.study.summary.text);
  d.qa.items.forEach((x, i) => scan(`/qa/items/${i}/answer`, x.answer));
  return errs;
}

/** A save may resolve flags but never delete or rewrite them, and may not invent new ones. */
export function flagErrors(prev: Draft, next: Draft): FieldError[] {
  const errs: FieldError[] = [];
  const byId = new Map(next.flags.map((f) => [f.id, f]));
  for (const f of prev.flags) {
    const n = byId.get(f.id);
    if (!n) errs.push({ path: "/flags", message: `flag ${f.id} cannot be deleted; mark it resolved instead` });
    else if (n.kind !== f.kind || n.sentenceId !== f.sentenceId || n.paragraphId !== f.paragraphId || n.message !== f.message) {
      errs.push({ path: "/flags", message: `flag ${f.id} can only be marked resolved` });
    }
  }
  if (next.flags.length !== prev.flags.length) errs.push({ path: "/flags", message: "flags cannot be added by a save" });
  return errs;
}

/** Edited text goes back to "draft" unless the teacher marks the sentence verified in the same save. */
export function applySentenceStatus(prev: Draft, next: Draft): Draft {
  const out = structuredClone(next);
  // By id, not position: making a page again replaces paragraphs.
  const before = new Map(prev.content.paragraphs.flatMap((p) => p.sentences).map((s) => [s.id, s]));
  out.content.paragraphs.forEach((p) =>
    p.sentences.forEach((s) => {
      const old = before.get(s.id);
      if (!old) return;
      const changed = s.source !== old.source || s.standard !== old.standard || s.simple !== old.simple;
      const markedVerifiedNow = s.status === "verified" && old.status !== "verified";
      if (changed && !markedVerifiedNow) s.status = "draft";
    }),
  );
  return out;
}

/** Line ids are unique and belong to their part, and every paragraph a line names is in the chapter. */
export function lessonErrors(d: Draft): FieldError[] {
  if (!d.lesson) return [];
  const ids = paragraphIdSet(d);
  const errs: FieldError[] = [];
  const seen = new Set<string>();
  d.lesson.topics.forEach((t, i) => {
    const at = `/lesson/topics/${i}`;
    if (seen.has(t.id)) errs.push({ path: `${at}/id`, message: "is used twice" });
    seen.add(t.id);
    for (const part of ["lines", "again"] as const) {
      t[part].forEach((l, n) => {
        const path = `${at}/${part}/${n}`;
        if (!l.id.startsWith(`${t.id}.${part === "lines" ? "l" : "a"}`)) errs.push({ path: `${path}/id`, message: "does not belong to this part" });
        if (seen.has(l.id)) errs.push({ path: `${path}/id`, message: "is used twice" });
        seen.add(l.id);
        for (const id of l.paragraphIds) if (!ids.has(id)) errs.push({ path: `${path}/paragraphIds`, message: `${id} is not a paragraph of this chapter` });
      });
    }
  });
  return errs;
}

const OPEN: Record<OpenItem["kind"], string> = {
  unwritten: "is not written yet", stale: "is out of date: the chapter text changed", empty: "has no words",
  check: "is marked for you to check", missing: "leaves out an idea of the chapter",
};
export const lessonBlockers = (items: OpenItem[]): FieldError[] =>
  items.map((o) => ({ path: `/lesson/${o.lineId ?? o.topicId}`, message: OPEN[o.kind] }));

export function allErrors(prev: Draft, next: Draft): FieldError[] {
  return [...lessonErrors(next), ...immutableErrors(prev, next), ...flagErrors(prev, next), ...citationErrors(next), ...mindmapErrors(next), ...markerErrors(next)];
}

export function approvalBlockers(d: Draft): FieldError[] {
  const errs: FieldError[] = [];
  d.flags.forEach((f, i) => {
    if (!f.resolved && BLOCKING.includes(f.kind)) errs.push({ path: `/flags/${i}`, message: `unresolved ${f.kind}: ${f.message}` });
  });
  d.content.paragraphs.forEach((p, i) =>
    p.sentences.forEach((s, j) => {
      if (s.status === "flagged") errs.push({ path: `/content/paragraphs/${i}/sentences/${j}`, message: `sentence ${s.id} is still flagged` });
    }),
  );
  return errs;
}

/** What the test AI (LLM_PROVIDER=fake) writes in place of a translation: "[hi] none of these 1". */
const SAMPLE = /\[(?:en|hi|kn|ta|te|mr|bn|gu|ml|or|pa|as)(?:-simple)?\]/;

function sampleIn(path: string, value: unknown): FieldError[] {
  if (typeof value === "string") return SAMPLE.test(value) ? [{ path, message: `sample text: ${value.slice(0, 80)}` }] : [];
  if (!value || typeof value !== "object") return [];
  return Object.entries(value).flatMap(([key, child]) => sampleIn(`${path}/${key}`, child));
}

/** Every piece of sample text in what students would get. */
export function sampleTextErrors(d: Draft): FieldError[] {
  return [
    ...(["content", "glossary", "study", "mindmap", "qa"] as const).flatMap((part) => sampleIn(`/${part}`, d[part])),
    ...(d.english?.checked ? sampleIn("/english", d.english) : []), // only checked English reaches students
    ...(d.lesson?.approvedBy ? lessonSampleErrors(d) : []),
    ...Object.entries(d.translations ?? {}).flatMap(([code, x]) => (x.checked ? sampleIn(`/translations/${code}`, x.strings) : [])), // only approved languages reach students
  ];
}

export const lessonSampleErrors = (d: Draft): FieldError[] =>
  (d.lesson?.topics ?? []).flatMap((t) => [...t.lines, ...t.again].flatMap((l) => sampleIn(`/lesson/${l.id}`, l.text)));

export function markVerified(d: Draft): Draft {
  const out = structuredClone(d);
  for (const p of out.content.paragraphs) for (const s of p.sentences) if (s.status !== "flagged") s.status = "verified";
  return out;
}
