import MiniSearch from "minisearch";
import type { Content, Qa, QaItem } from "../lib/types";

const MARKER = /\[\[[a-z0-9-]+\|([^\]]*)\]\]/g;
const STOPWORDS = new Set(["क्या", "है", "हैं", "के", "का", "की", "में", "कैसे", "क्यों", "कौन", "और", "से", "what", "is", "are", "the", "a", "an", "how", "why", "of", "in", "do", "does"]);

export function stripMarkers(text: string): string {
  return text.replace(MARKER, "$1");
}

/** Whitespace and punctuation split, NFC, lowercase, no stemming. Combining marks and ZWJ/ZWNJ are kept. */
export function tokenize(text: string): string[] {
  return stripMarkers(text)
    .normalize("NFC")
    .toLowerCase()
    .split(/[^\p{L}\p{M}\p{N}\u200c\u200d]+/u)
    .filter(Boolean);
}

interface Doc {
  id: string;
  kind: "qa" | "p";
  refId: string;
  questions: string;
  text: string;
}

export interface SearchIndex {
  ms: MiniSearch<Doc>;
  qa: QaItem[];
}

export function buildIndex(content: Content, qa: Qa | undefined): SearchIndex {
  const ms = new MiniSearch<Doc>({
    fields: ["questions", "text"],
    storeFields: ["kind", "refId"],
    tokenize,
    processTerm: (t) => t,
  });
  const items = qa?.items ?? [];
  ms.addAll(items.map((i) => ({ id: `qa:${i.id}`, kind: "qa" as const, refId: i.id, questions: i.questions.join(" \n "), text: "" })));
  ms.addAll(
    content.paragraphs.map((p) => ({
      id: `p:${p.id}`,
      kind: "p" as const,
      refId: p.id,
      questions: "",
      text: p.sentences.map((s) => `${s.standard} ${s.simple} ${s.source}`).join(" "),
    })),
  );
  return { ms, qa: items };
}

function dice(a: string[], b: string[]): number {
  const setB = new Set(b);
  const shared = new Set(a.filter((t) => setB.has(t)));
  return a.length + b.length === 0 ? 0 : (2 * shared.size) / (new Set(a).size + setB.size);
}

export const QA_THRESHOLD = 0.6;

/** A stored answer is shown only when one phrasing clearly matches (dice >= 0.6 and one content word shared). */
export function searchQA(index: SearchIndex, query: string): { item: QaItem; score: number } | null {
  const q = tokenize(query);
  if (q.filter((t) => !STOPWORDS.has(t)).length === 0) return null;
  const hits = index.ms.search(query, { combineWith: "OR", filter: (r) => r.kind === "qa" }).slice(0, 5);
  let best: { item: QaItem; score: number } | null = null;
  for (const h of hits) {
    const item = index.qa.find((i) => i.id === h.refId);
    if (!item) continue;
    for (const phrase of item.questions) {
      const p = tokenize(phrase);
      const sharedContent = q.some((t) => !STOPWORDS.has(t) && p.includes(t));
      const score = dice(q, p);
      if (sharedContent && score >= QA_THRESHOLD && (!best || score > best.score)) best = { item, score };
    }
  }
  return best;
}

export function searchParagraphs(index: SearchIndex, query: string, limit = 3): string[] {
  if (!tokenize(query).length) return [];
  return index.ms
    .search(query, { combineWith: "OR", filter: (r) => r.kind === "p" })
    .slice(0, limit)
    .map((h) => h.refId as string);
}
