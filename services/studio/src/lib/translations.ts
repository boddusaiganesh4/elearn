import type { Draft, Translation } from "@/lib/types";

/**
 * The chapter in more languages (MULTI-LANGUAGE-PLAN.md). Pure rules used by both the editor and the server. A language is a
 * flat list of translated lines, draft.translations[code].strings, each under a path such as "quiz/q1/options/a/text", with
 * what it was made from. view, walk and madeFrom must agree with the pipeline (app/stages/localize.py), which makes the lines.
 */

/** The app's languages besides English, in the order they are offered. */
export const CHAPTER_LANGUAGES = ["hi", "te", "kn"] as const;
const OWN_NAME: Record<string, string> = { en: "English", hi: "हिन्दी", te: "తెలుగు", kn: "ಕನ್ನಡ" };
export const ownName = (code: string): string => OWN_NAME[code] ?? code;

const MARKER = /\[\[[a-z0-9]+(?:-[a-z0-9]+)*\|([^\]]+)\]\]/g;
const plain = (text: string | undefined) => (text ?? "").replace(MARKER, "$1").split(/\s+/).filter(Boolean).join(" ").normalize("NFC");

/** Everything that is written in a language, in English. For the class language only the voice lesson. */
export function view(d: Draft, code: string): Record<string, unknown> {
  const { content, english = {}, lesson } = d;
  let out: Record<string, unknown> = {};
  if (code !== content.targetLanguage) {
    const simple = new Map((english.sentences ?? []).map((e) => [e.id, e.simple]));
    const meanings = new Map((english.glossary ?? []).map((g) => [g.id, g]));
    out = {
      title: { title: content.title.source },
      sentences: content.paragraphs.filter((p) => p.kind !== "equation")
        .flatMap((p) => p.sentences.map((s) => ({ id: s.id, standard: plain(s.source), simple: plain(simple.get(s.id) ?? s.source) }))),
      pages: english.pages ?? [], figures: english.figures ?? [], equations: english.equations ?? [],
      summary: english.summary ?? {},
      flashcards: english.flashcards ?? [], quiz: english.quiz ?? [],
      workedExamples: english.workedExamples ?? [], comparisonTables: english.comparisonTables ?? [],
      qa: english.qa ?? [],
      glossary: d.glossary.terms.map((g) => ({ id: g.id, localized: g.en, definition: meanings.get(g.id)?.definition ?? "", example: meanings.get(g.id)?.example ?? "" })),
      mindmap: english.mindmap ?? [],
    };
  }
  if (lesson) {
    out.speakers = { ...lesson.speakers };
    out.topics = lesson.topics.map((x) => ({ id: x.id, title: x.title }));
    out.lesson = lesson.topics.flatMap((x) => [...x.lines, ...x.again].map((l) => ({ id: l.id, text: plain(l.text) })));
  }
  return out;
}

/** An item of a list is named by its id or page number, else by its place. */
const nameOf = (item: unknown, i: number): string | number => {
  if (!item || typeof item !== "object" || Array.isArray(item)) return i;
  const x = item as { id?: string; n?: number };
  return x.id ?? x.n ?? i;
};

function walk(node: unknown, path: string, out: Map<string, string>): Map<string, string> {
  if (typeof node === "string") { if (node.trim()) out.set(path, node); }
  else if (Array.isArray(node)) node.forEach((item, i) => walk(item, `${path}/${nameOf(item, i)}`, out));
  else if (node && typeof node === "object") {
    for (const [key, value] of Object.entries(node)) if (key !== "id" && key !== "n") walk(value, path ? `${path}/${key}` : key, out);
  }
  return out;
}

/** The English of every line this language needs, by path. */
export const sourceLines = (d: Draft, code: string): Map<string, string> => walk(view(d, code), "", new Map());

/** The first 12 characters of SHA-1: what a translated line remembers about the English it came from. */
export function madeFrom(text: string): string {
  const bytes = new TextEncoder().encode(text);
  const blocks = ((bytes.length + 8) >> 6) + 1;
  const words = new Uint32Array(blocks * 16);
  bytes.forEach((b, i) => { words[i >> 2] |= b << (24 - (i % 4) * 8); });
  words[bytes.length >> 2] |= 0x80 << (24 - (bytes.length % 4) * 8);
  words[words.length - 1] = bytes.length * 8;
  const rot = (x: number, n: number) => (x << n) | (x >>> (32 - n));
  const h = [0x67452301, 0xefcdab89, 0x98badcfe, 0x10325476, 0xc3d2e1f0];
  const w = new Int32Array(80);
  for (let at = 0; at < words.length; at += 16) {
    for (let i = 0; i < 80; i++) w[i] = i < 16 ? words[at + i] : rot(w[i - 3] ^ w[i - 8] ^ w[i - 14] ^ w[i - 16], 1);
    let [a, b, c, d, e] = h;
    for (let i = 0; i < 80; i++) {
      const [f, k] = i < 20 ? [(b & c) | (~b & d), 0x5a827999] : i < 40 ? [b ^ c ^ d, 0x6ed9eba1]
        : i < 60 ? [(b & c) | (b & d) | (c & d), 0x8f1bbcdc] : [b ^ c ^ d, 0xca62c1d6];
      const next = (rot(a, 5) + f + e + k + w[i]) | 0;
      [e, d, c, b, a] = [d, c, rot(b, 30), a, next];
    }
    [a, b, c, d, e].forEach((x, i) => { h[i] = (h[i] + x) | 0; });
  }
  return h.map((x) => (x >>> 0).toString(16).padStart(8, "0")).join("").slice(0, 12);
}

export type TranslationState = {
  source: Map<string, string>;
  /** No line yet. */
  missing: Set<string>;
  /** The English changed after the line was made. */
  stale: Set<string>;
  /** The AI's checks still doubt these. */
  flagged: Set<string>;
  /** Approved, and nothing changed since. Only then do students get it. */
  checked: boolean;
};

export function translationState(d: Draft, code: string): TranslationState {
  const source = sourceLines(d, code);
  const have = d.translations?.[code];
  const missing = new Set<string>();
  const stale = new Set<string>();
  for (const [path, english] of source) {
    if (!have?.strings[path]?.trim()) missing.add(path);
    else if (have.from[path] !== madeFrom(english)) stale.add(path);
  }
  const flagged = new Set(Object.keys(have?.flags ?? {}).filter((p) => source.has(p)));
  return { source, missing, stale, flagged, checked: !!have?.checked && source.size > 0 && !missing.size && !stale.size };
}

/**
 * What a change from `prev` to `next` does to the other languages. Lines of items that are gone are dropped. A line the
 * teacher typed counts as made from today's English and is no longer doubted. An approval holds only while every line stays
 * as it was approved; only `approved` (the server, for a signed-in teacher) can give one. `machine`: the language the AI
 * just wrote, whose notes about doubtful lines are kept.
 */
export function applyTranslationRules(prev: Draft, next: Draft, { machine, approved }: { machine?: string; approved?: string } = {}): Draft {
  if (!next.translations) return next;
  const out = structuredClone(next);
  for (const [code, block] of Object.entries(out.translations!)) {
    const before: Translation | undefined = prev.translations?.[code];
    const source = sourceLines(out, code);
    for (const map of [block.strings, block.from, block.flags ?? {}]) for (const path of Object.keys(map)) if (!source.has(path)) delete map[path];
    let touched = false;
    for (const [path, text] of Object.entries(block.strings)) {
      if (before?.strings[path] === text) continue;
      touched = true;
      if (code === machine) continue;
      block.from[path] = madeFrom(source.get(path)!);
      delete block.flags?.[path];
    }
    if (block.flags && !Object.keys(block.flags).length) delete block.flags;
    if (code === approved) continue;
    delete block.checked;
    delete block.checkedBy;
    delete block.checkedAt;
    const whole = [...source].every(([path, english]) => block.strings[path]?.trim() && block.from[path] === madeFrom(english));
    if (before?.checked && !touched && whole) Object.assign(block, { checked: true, checkedBy: before.checkedBy, checkedAt: before.checkedAt });
  }
  return out;
}

/** The teacher's own words for one line. */
export function editTranslation(d: Draft, code: string, path: string, text: string): void {
  const block = ((d.translations ??= {})[code] ??= { strings: {}, from: {} });
  if (text) block.strings[path] = text;
  else delete block.strings[path];
}

type Box = Record<string, unknown> | unknown[];

/** Put `text` at `keys` inside `root`; in a list a key is an item's id or page number, else its place. */
function put(root: unknown, keys: string[], text: string): void {
  let box = root as Box | undefined;
  for (const [i, key] of keys.entries()) {
    if (!box) return;
    const at = Array.isArray(box) ? box.findIndex((item, n) => String(nameOf(item, n)) === key) : key;
    if (Array.isArray(box) && (at as number) < 0) return;
    const holder = box as Record<string, unknown>;
    if (i === keys.length - 1) holder[at] = text;
    else box = holder[at] as Box | undefined;
  }
}

/** The draft as a student who reads this language gets it, for the preview. */
export function inLanguage(d: Draft, code: string): Draft {
  const out = structuredClone(d);
  const strings = out.translations?.[code]?.strings ?? {};
  out.content.targetLanguage = code;
  const sentences = out.content.paragraphs.flatMap((p) => p.sentences);
  for (const [path, text] of Object.entries(strings)) {
    const [section, ...keys] = path.split("/");
    if (section === "title") out.content.title.target = text;
    else if (section === "sentences") put(sentences, keys, text);
    else if (section === "pages" || section === "figures" || section === "equations") put(out.content[section], keys, text);
    else if (section === "summary") put(out.study.summary, keys, text);
    else if (section === "flashcards" || section === "quiz" || section === "workedExamples" || section === "comparisonTables") put(out.study[section], keys, text);
    else if (section === "qa") put(out.qa.items, keys, text);
    else if (section === "glossary") put(out.glossary.terms, keys, text);
    else if (section === "mindmap") put(out.mindmap.nodes, keys, text);
  }
  return out;
}
