/**
 * Review canvas logic (plan 5.2), kept free of React so it can be unit tested:
 * the risk-ordered triage queue, the word diff against an earlier revision, and the confidence lens.
 */
import { flagRows } from "@/lib/web/flags";
import type { Draft, Sentence } from "@/lib/types";

/** Below this the pipeline was unsure about a sentence; the queue lists it even without a flag. */
export const LOW_CONFIDENCE = 0.6;

/** Lower is riskier. Numbers and equations first: a wrong number teaches a wrong fact. */
export const RISK: Record<string, number> = {
  number_mismatch: 0,
  equation_mismatch: 0,
  missing_citation: 1,
  page_check: 1,
  flagged_sentence: 2,
  low_confidence: 3,
  back_translation_diff: 4,
  term_not_locked: 5,
  ocr_uncertain: 6,
};

export type TriageItem = {
  /** The sentence id, or the paragraph id for paragraph-wide flags. */
  key: string;
  paragraphId: string;
  sentenceId?: string;
  kinds: string[];
  messages: string[];
  /** Ids accepted by the "resolve" action: draft flag ids and `sentence-<id>` for a sentence marked flagged. */
  flagIds: string[];
  risk: number;
  blocking: boolean;
};

/** Everything still open, one item per sentence (or paragraph), riskiest first, then in reading order. */
export function triageQueue(d: Draft, low = LOW_CONFIDENCE): TriageItem[] {
  const order = new Map<string, number>();
  const sentenceOf = new Map<string, Sentence>();
  let i = 0;
  for (const p of d.content.paragraphs) {
    order.set(p.id, i++);
    for (const s of p.sentences) {
      order.set(s.id, i++);
      sentenceOf.set(s.id, s);
    }
  }
  const items = new Map<string, TriageItem>();
  const add = (key: string, paragraphId: string, sentenceId: string | undefined, kind: string, message: string, flagId: string | null, blocking: boolean) => {
    const item = items.get(key) ?? { key, paragraphId, sentenceId, kinds: [], messages: [], flagIds: [], risk: 99, blocking: false };
    if (!item.kinds.includes(kind)) item.kinds.push(kind);
    item.messages.push(message);
    if (flagId) item.flagIds.push(flagId);
    item.risk = Math.min(item.risk, RISK[kind] ?? 9);
    item.blocking ||= blocking;
    items.set(key, item);
  };
  for (const r of flagRows(d)) {
    if (r.resolved || !r.paragraphId) continue;
    add(r.sentenceId ?? r.paragraphId, r.paragraphId, r.sentenceId, r.kind, r.message, r.id, r.blocking);
  }
  for (const p of d.content.paragraphs) {
    for (const s of p.sentences) {
      const unsure = s.status !== "verified" && typeof s.confidence === "number" && s.confidence < low;
      if (unsure && !items.get(s.id)?.kinds.includes("low_confidence")) {
        add(s.id, p.id, s.id, "low_confidence", `Confidence ${Math.round((s.confidence ?? 0) * 100)}%`, null, false);
      }
    }
  }
  return [...items.values()].sort((a, b) => a.risk - b.risk || (order.get(a.key) ?? 0) - (order.get(b.key) ?? 0));
}

/** The next (+1) or previous (-1) item after `current`, wrapping round. With no current item, the first or last. */
export function stepQueue(queue: TriageItem[], current: string | undefined, dir: 1 | -1): TriageItem | undefined {
  if (!queue.length) return undefined;
  const at = current === undefined ? -1 : queue.findIndex((q) => q.key === current || q.sentenceId === current);
  if (at < 0) return dir === 1 ? queue[0] : queue[queue.length - 1];
  return queue[(at + dir + queue.length) % queue.length];
}

// ---------------------------------------------------------------- word diff

export type DiffPart = { op: "same" | "ins" | "del"; text: string };

const tokens = (s: string) => s.match(/\s+|[^\s]+/gu) ?? [];

/** Word-level diff (longest common subsequence over words and spaces). Very long inputs fall back to "all replaced". */
export function wordDiff(before: string, after: string): DiffPart[] {
  if (before === after) return before ? [{ op: "same", text: before }] : [];
  const a = tokens(before);
  const b = tokens(after);
  if (a.length * b.length > 250_000) return [...(before ? [{ op: "del" as const, text: before }] : []), ...(after ? [{ op: "ins" as const, text: after }] : [])];
  // lcs[i][j] = common length of a[i..] and b[j..]
  const lcs: Uint32Array[] = Array.from({ length: a.length + 1 }, () => new Uint32Array(b.length + 1));
  for (let i = a.length - 1; i >= 0; i--) {
    for (let j = b.length - 1; j >= 0; j--) lcs[i][j] = a[i] === b[j] ? lcs[i + 1][j + 1] + 1 : Math.max(lcs[i + 1][j], lcs[i][j + 1]);
  }
  const out: DiffPart[] = [];
  const push = (op: DiffPart["op"], text: string) => {
    const last = out[out.length - 1];
    if (last && last.op === op) last.text += text;
    else out.push({ op, text });
  };
  let i = 0;
  let j = 0;
  while (i < a.length && j < b.length) {
    if (a[i] === b[j]) { push("same", a[i]); i++; j++; }
    else if (lcs[i + 1][j] >= lcs[i][j + 1]) push("del", a[i++]);
    else push("ins", b[j++]);
  }
  while (i < a.length) push("del", a[i++]);
  while (j < b.length) push("ins", b[j++]);
  return out;
}

// ---------------------------------------------------------------- confidence lens

export type Lens = { tone: "ok" | "bad" | "low" | "plain"; icon: string; label: "lensVerified" | "lensFlagged" | "lensLow" | "lensDraft"; pct?: number };

/** How the lens shows a sentence: an icon and words as well as a tint, never colour alone. */
export function lensOf(s: Sentence, low = LOW_CONFIDENCE): Lens {
  const pct = typeof s.confidence === "number" ? Math.round(s.confidence * 100) : undefined;
  if (s.status === "verified") return { tone: "ok", icon: "✓", label: "lensVerified", pct };
  if (s.status === "flagged") return { tone: "bad", icon: "⚑", label: "lensFlagged", pct };
  if (typeof s.confidence === "number" && s.confidence < low) return { tone: "low", icon: "◔", label: "lensLow", pct };
  return { tone: "plain", icon: "○", label: "lensDraft", pct };
}

// ---------------------------------------------------------------- actions (mutate a draft copy inside update())

function sentenceIn(d: Draft, sentenceId: string): Sentence | undefined {
  for (const p of d.content.paragraphs) for (const s of p.sentences) if (s.id === sentenceId) return s;
  return undefined;
}

/** "V": the teacher has checked the sentence, so its open flags are settled too. */
export function verifySentence(d: Draft, sentenceId: string) {
  const s = sentenceIn(d, sentenceId);
  if (!s) return;
  s.status = "verified";
  for (const f of d.flags) if (f.sentenceId === sentenceId) f.resolved = true;
}

/** "F": ask a colleague to look. A flagged sentence blocks approval until someone clears it. */
export function flagSentence(d: Draft, sentenceId: string) {
  const s = sentenceIn(d, sentenceId);
  if (s) s.status = s.status === "flagged" ? "draft" : "flagged";
}

// ---------------------------------------------------------------- undo history kept across visits (plan 5.2)

/** Per-sentence undo stacks, keyed by "sentenceId:level". Kept on this device only, per draft, for 30 days. */
export type UndoHistory = Record<string, string[]>;
type UndoStore = Pick<Storage, "getItem" | "setItem" | "removeItem" | "key" | "length">;

export const UNDO_PREFIX = "studio-undo:";
const UNDO_DAYS = 30;
const UNDO_PER_SENTENCE = 20;
const UNDO_SENTENCES = 400;

const storage = (): UndoStore | null => {
  try {
    return typeof window === "undefined" ? null : window.localStorage;
  } catch {
    return null; // storage disabled
  }
};

/** Push text unless it repeats the top; keep at most 20 per sentence and the 400 most recently touched sentences. */
export function pushUndo(h: UndoHistory, key: string, text: string): UndoHistory {
  const stack = h[key] ?? [];
  if (stack[stack.length - 1] === text) return h;
  const { [key]: _old, ...rest } = h;
  void _old;
  const keys = Object.keys(rest);
  const kept = keys.length >= UNDO_SENTENCES ? Object.fromEntries(keys.slice(keys.length - UNDO_SENTENCES + 1).map((k) => [k, rest[k]])) : rest;
  return { ...kept, [key]: [...stack.slice(-(UNDO_PER_SENTENCE - 1)), text] };
}

export function loadUndo(draftId: string, now = Date.now(), store: UndoStore | null = storage()): UndoHistory {
  try {
    const raw = store?.getItem(UNDO_PREFIX + draftId);
    if (!raw) return {};
    const saved = JSON.parse(raw) as { savedAt: number; h: UndoHistory };
    if (typeof saved.savedAt !== "number" || now - saved.savedAt > UNDO_DAYS * 86400_000) {
      store?.removeItem(UNDO_PREFIX + draftId);
      return {};
    }
    return saved.h && typeof saved.h === "object" ? saved.h : {};
  } catch {
    return {};
  }
}

export function saveUndo(draftId: string, h: UndoHistory, now = Date.now(), store: UndoStore | null = storage()): void {
  try {
    if (!Object.keys(h).length) store?.removeItem(UNDO_PREFIX + draftId);
    else store?.setItem(UNDO_PREFIX + draftId, JSON.stringify({ savedAt: now, h }));
  } catch {
    // full or disabled storage: undo still works for this visit
  }
}

/** On sign-out: the next person on a shared computer must not see someone's earlier wording. */
export function clearAllUndo(store: UndoStore | null = storage()): void {
  if (!store) return;
  const keys: string[] = [];
  for (let i = 0; i < store.length; i++) {
    const k = store.key(i);
    if (k?.startsWith(UNDO_PREFIX)) keys.push(k);
  }
  for (const k of keys) store.removeItem(k);
}

// ---------------------------------------------------------------- glossary in context (plan 5.2)

const TERM_MARKER = /\[\[([a-z0-9]+(?:-[a-z0-9]+)*)\|([^\]]*)\]\]/g;

/** Term ids marked in a text, in order, without repeats. */
export function termsIn(text: string): string[] {
  return [...new Set([...text.matchAll(TERM_MARKER)].map((m) => m[1]))];
}

/** Sentence ids whose standard or simple text marks this term. */
export function termUsage(d: Draft, termId: string): string[] {
  const out: string[] = [];
  for (const p of d.content.paragraphs) for (const s of p.sentences) if (termsIn(s.standard).includes(termId) || termsIn(s.simple).includes(termId)) out.push(s.id);
  return out;
}

export function setTermStatus(d: Draft, termId: string, status: "proposed" | "locked") {
  const term = d.glossary.terms.find((x) => x.id === termId);
  if (term) term.status = status;
}

/** Reject a proposed term: drop it from the glossary and keep its words as plain text everywhere it was marked. */
export function rejectTerm(d: Draft, termId: string) {
  const unwrap = (text: string) => text.replace(TERM_MARKER, (all, id: string, shown: string) => (id === termId ? shown : all));
  d.glossary.terms = d.glossary.terms.filter((x) => x.id !== termId);
  for (const p of d.content.paragraphs) for (const s of p.sentences) { s.standard = unwrap(s.standard); s.simple = unwrap(s.simple); }
  d.study.summary.text = unwrap(d.study.summary.text);
  for (const q of d.qa.items) q.answer = unwrap(q.answer);
  for (const n of d.mindmap.nodes) if (n.termId === termId) delete n.termId;
  for (const c of d.study.flashcards) if (c.termId === termId) delete c.termId;
}
