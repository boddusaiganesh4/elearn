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
