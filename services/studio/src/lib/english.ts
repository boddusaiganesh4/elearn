import type { Draft, DraftEnglish } from "@/lib/types";

/**
 * The chapter in English beside the class language (plan phase 9). Pure rules used by both the editor and the server:
 * what needs English, what is missing, and what went out of date when the class-language text changed. The pipeline
 * has the same table of shapes (app/stages/english.py), so both agree on what is complete.
 */

export type Section =
  | "sentences" | "summary" | "flashcards" | "quiz" | "workedExamples" | "comparisonTables"
  | "qa" | "glossary" | "mindmap" | "pages" | "figures" | "equations";

export const SECTIONS: Section[] = ["sentences", "summary", "glossary", "mindmap", "flashcards", "quiz", "qa", "workedExamples", "comparisonTables", "pages", "figures", "equations"];

/** `shape` is the class-language text laid out like the item's English entry. */
export type Need = { key: string; section: Section; id: string; shape: Record<string, unknown>; extra?: string };

const MARKER = /\[\[[a-z0-9-]+\|([^\]]*)\]\]/g;
const plain = (v: unknown): unknown =>
  typeof v === "string" ? v.replace(MARKER, "$1")
  : Array.isArray(v) ? v.map(plain)
  : v && typeof v === "object" ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, plain(x)]))
  : v;

export function needs(d: Draft): Need[] {
  const out: Need[] = [];
  const add = (section: Section, id: string, shape: Record<string, unknown>, extra?: string) =>
    out.push({ key: id ? `${section}:${id}` : section, section, id, shape: plain(shape) as Record<string, unknown>, extra });
  for (const p of d.content.paragraphs) if (p.kind !== "equation") for (const s of p.sentences) add("sentences", s.id, { simple: s.source });
  add("summary", "", { text: d.study.summary.text });
  for (const g of d.glossary.terms) if (g.definition) add("glossary", g.id, { definition: g.definition, example: g.example ?? "" });
  for (const n of d.mindmap.nodes) add("mindmap", n.id, { label: n.label, definition: n.definition ?? "", example: n.example ?? "" });
  for (const c of d.study.flashcards) add("flashcards", c.id, { front: c.front, back: c.back });
  for (const q of d.study.quiz) {
    add("quiz", q.id, { stem: q.stem, hint: q.hint, explanation: q.explanation, options: q.options.map((o) => ({ id: o.id, text: o.text, ifChosen: o.ifChosen ?? "" })) }, q.correctOptionId);
  }
  for (const i of d.qa.items) add("qa", i.id, { questions: i.questions, answer: i.answer });
  for (const w of d.study.workedExamples ?? []) add("workedExamples", w.id, { title: w.title, steps: w.steps });
  for (const x of d.study.comparisonTables ?? []) add("comparisonTables", x.id, { title: x.title, columns: x.columns, rows: x.rows });
  for (const p of d.content.pages ?? []) add("pages", String(p.n), { title: p.title });
  for (const f of d.content.figures ?? []) add("figures", f.id, { alt: f.alt, longDescription: f.longDescription });
  for (const e of d.content.equations ?? []) add("equations", e.id, { spoken: e.spoken });
  return out;
}

type Entry = Record<string, unknown>;
const idOf = (section: Section, e: Entry) => String(section === "pages" ? e.n : e.id);

export function entries(english: DraftEnglish | undefined): Map<string, Entry> {
  const out = new Map<string, Entry>();
  if (!english) return out;
  if (english.summary) out.set("summary", english.summary);
  for (const section of SECTIONS) {
    if (section === "summary") continue;
    for (const e of (english[section] ?? []) as Entry[]) out.set(`${section}:${idOf(section, e)}`, e);
  }
  return out;
}

/** Every piece of class-language text has English in the same place; option ids match exactly. */
function covers(want: unknown, got: unknown): boolean {
  if (typeof want === "string") return !want.trim() || (typeof got === "string" && !!got.trim());
  if (Array.isArray(want)) return Array.isArray(got) && got.length === want.length && want.every((w, i) => covers(w, got[i]));
  if (!got || typeof got !== "object") return false;
  return Object.entries(want as Entry).every(([k, v]) => (k === "id" ? (got as Entry).id === v : covers(v, (got as Entry)[k])));
}

export type EnglishState = { missing: Set<string>; stale: Set<string>; total: number; checked: boolean };

export function englishState(d: Draft): EnglishState {
  const have = entries(d.english);
  const all = needs(d);
  const missing = new Set(all.filter((n) => !covers(n.shape, have.get(n.key))).map((n) => n.key));
  const stale = new Set((d.english?.stale ?? []).filter((k) => !missing.has(k)));
  return { missing, stale, total: all.length, checked: !!d.english?.checked && !missing.size && !stale.size };
}

/**
 * What a change from `prev` to `next` does to the English: class-language text that changed (without its English changing
 * too) is out of date, entries of removed items go, and "checked" holds only while nothing is missing or out of date.
 * Ticking "checked" in a change that leaves the class-language text alone accepts what was out of date: the teacher has
 * read it. `made` names the entries the AI just wrote, which are new text nobody has read.
 */
export function applyEnglishRules(prev: Draft, next: Draft, made: string[] = []): Draft {
  if (!next.english) return next;
  const out = structuredClone(next);
  const english = out.english!;
  const signature = (n: Need) => JSON.stringify([n.shape, n.extra]);
  const before = new Map(needs(prev).map((n) => [n.key, signature(n)]));
  const now = needs(out);
  const changed = now.filter((n) => before.has(n.key) && before.get(n.key) !== signature(n)).map((n) => n.key);
  const was = entries(prev.english);
  const is = entries(english);
  const stale = new Set([...(prev.english?.stale ?? []), ...changed]);
  for (const [key, e] of is) if (JSON.stringify(was.get(key)) !== JSON.stringify(e)) stale.delete(key);
  for (const key of made) stale.delete(key);
  if (english.checked && !prev.english?.checked && !changed.length) stale.clear();

  const alive = new Set(now.map((n) => n.key));
  if (!alive.has("summary")) delete english.summary;
  for (const section of SECTIONS) {
    if (section === "summary" || !english[section]) continue;
    const kept = (english[section] as Entry[]).filter((e) => alive.has(`${section}:${idOf(section, e)}`));
    if (kept.length) (english as Record<string, unknown>)[section] = kept;
    else delete english[section];
  }
  const left = [...stale].filter((k) => alive.has(k) && is.has(k));
  if (left.length) english.stale = left;
  else delete english.stale;
  if (!english.checked || made.length || !englishState(out).checked) delete english.checked;
  return out;
}

/** An empty entry with the shape of its item, for a teacher who writes the English by hand. */
function blank(want: unknown): unknown {
  if (typeof want === "string") return "";
  if (Array.isArray(want)) return want.map(blank);
  return Object.fromEntries(Object.entries(want as Entry).map(([k, v]) => [k, k === "id" ? v : blank(v)]));
}

/** Change one entry in place, creating it (and the English block) if it is missing. */
export function editEnglish(d: Draft, need: Need, change: (entry: Entry) => void): void {
  const english = (d.english ??= {});
  const shaped = (have: Entry | undefined): Entry => {
    const base = blank(need.shape) as Entry;
    const merge = (into: unknown, from: unknown): unknown => {
      if (typeof into === "string") return typeof from === "string" && from ? from : into;
      if (Array.isArray(into)) return into.map((x, i) => merge(x, Array.isArray(from) ? from[i] : undefined));
      return Object.fromEntries(Object.entries(into as Entry).map(([k, v]) => [k, k === "id" ? v : merge(v, (from as Entry | undefined)?.[k])]));
    };
    return merge(base, have) as Entry;
  };
  if (need.section === "summary") {
    const entry = shaped(english.summary);
    change(entry);
    english.summary = entry as { text: string };
    return;
  }
  const list = ((english as Record<string, unknown>)[need.section] ??= []) as Entry[];
  const at = list.findIndex((e) => idOf(need.section, e) === need.id);
  const entry = { ...shaped(list[at]), ...(need.section === "pages" ? { n: Number(need.id) } : { id: need.id }) };
  change(entry);
  if (at < 0) list.push(entry);
  else list[at] = entry;
}
