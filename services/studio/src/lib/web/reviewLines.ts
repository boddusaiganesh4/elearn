/**
 * The review screen's one rule, kept free of React so it can be tested: every piece of text has a path (the same paths
 * translations use, such as "quiz/q1/options/a/text"), and the chosen language fills it in. Where it is stored differs:
 * the class language is the draft itself, English is draft.english, another language is draft.translations[code].
 */
import { t, type Key } from "@/i18n";
import { editEnglish, englishState, needs, type Need } from "@/lib/english";
import { openItems } from "@/lib/lesson";
import { CHAPTER_LANGUAGES, editTranslation, madeFrom, sourceLines, translationState } from "@/lib/translations";
import { flagRows } from "@/lib/web/flags";
import { shortId } from "@/lib/web/labels";
import { outlineProblems } from "@/lib/web/outline";
import { setTermStatus, triageQueue, verifySentence } from "@/lib/web/review";
import type { Draft } from "@/lib/types";

export const SECTION_IDS = ["text", "mindmap", "flashcards", "quiz", "summary", "glossary", "lesson", "qa", "pages"] as const;
export type SectionId = (typeof SECTION_IDS)[number];

const PREFIX: Record<SectionId, string[]> = {
  text: ["title/", "sentences/", "figures/", "equations/"], mindmap: ["mindmap/"], flashcards: ["flashcards/"], quiz: ["quiz/"],
  summary: ["summary/", "workedExamples/", "comparisonTables/"], glossary: ["glossary/"], lesson: ["lesson/", "topics/", "speakers/"],
  qa: ["qa/"], pages: ["pages/"],
};
export const sectionOf = (path: string): SectionId | undefined => SECTION_IDS.find((id) => PREFIX[id].some((p) => path.startsWith(p)));

/** What the learner app calls each section, shown beside the English name. Same words as services/learner/src/i18n. */
export const APP_NAMES: Record<string, Record<SectionId, string>> = {
  hi: { text: "पढ़ें", mindmap: "माइंड मैप", flashcards: "फ़्लैशकार्ड", quiz: "क्विज़", summary: "सारांश", glossary: "शब्द", lesson: "सुनें", qa: "पूछें", pages: "किताब के पेज" },
  te: { text: "చదువు", mindmap: "మైండ్ మ్యాప్", flashcards: "ఫ్లాష్‌కార్డులు", quiz: "క్విజ్", summary: "సారాంశం", glossary: "పదాలు", lesson: "విను", qa: "అడుగు", pages: "పాఠ్యపుస్తక పేజీలు" },
  kn: { text: "ಓದಿ", mindmap: "ಮೈಂಡ್ ಮ್ಯಾಪ್", flashcards: "ಫ್ಲ್ಯಾಷ್‌ಕಾರ್ಡ್‌ಗಳು", quiz: "ರಸಪ್ರಶ್ನೆ", summary: "ಸಾರಾಂಶ", glossary: "ಪದಗಳು", lesson: "ಕೇಳಿ", qa: "ಕೇಳಿ", pages: "ಪಠ್ಯಪುಸ್ತಕದ ಪುಟಗಳು" },
};

/** The English of every line of the chapter, by path. */
export const englishLines = (d: Draft): Map<string, string> => sourceLines(d, "");

const SPOKEN = new Set(["lesson", "topics", "speakers"]);

/** An item of a list is named by its id or page number, else by its place (as in lib/translations.ts). */
const nameOf = (item: unknown, i: number): string | number => {
  if (!item || typeof item !== "object" || Array.isArray(item)) return i;
  const x = item as { id?: string; n?: number };
  return x.id ?? x.n ?? i;
};
type Box = Record<string, unknown>;
const keyIn = (box: unknown, key: string): string | number => (Array.isArray(box) ? box.findIndex((item, i) => String(nameOf(item, i)) === key) : key);
const dig = (root: unknown, keys: string[]): unknown => keys.reduce<unknown>((box, key) => (box as Box | undefined)?.[keyIn(box, key)], root);
function put(root: unknown, keys: string[], text: string): void {
  const holder = dig(root, keys.slice(0, -1)) as Box | undefined;
  if (!holder) return;
  const at = keyIn(holder, keys[keys.length - 1]);
  if (at !== -1) holder[at] = text;
}

const sentenceOf = (d: Draft, id: string) => d.content.paragraphs.flatMap((p) => p.sentences).find((s) => s.id === id);
const lineOf = (d: Draft, id: string) => d.lesson?.topics.flatMap((x) => [...x.lines, ...x.again]).find((l) => l.id === id);

/** Where the draft keeps one section of the class-language text. */
function rootOf(d: Draft, section: string): unknown {
  switch (section) {
    case "title": return d.content.title;
    case "sentences": return d.content.paragraphs.flatMap((p) => p.sentences);
    case "pages": case "figures": case "equations": return d.content[section];
    case "summary": return d.study.summary;
    case "flashcards": case "quiz": case "workedExamples": case "comparisonTables": return d.study[section];
    case "qa": return d.qa.items;
    case "glossary": return d.glossary.terms;
    case "mindmap": return d.mindmap.nodes;
    default: return undefined;
  }
}
const ownKeys = (section: string, keys: string[]) => (section === "title" ? ["target"] : keys);

/** One line in one language. "" when that language does not have it. Glossary markers are kept. */
export function lineValue(d: Draft, code: string, path: string): string {
  const [section, ...keys] = path.split("/");
  const text = (v: unknown) => (typeof v === "string" ? v : "");
  if (SPOKEN.has(section)) {
    if (code !== "en") return d.translations?.[code]?.strings[path] ?? "";
    if (section === "speakers") return text(d.lesson?.speakers[keys[0] as "teacher" | "student"]);
    if (section === "topics") return text(d.lesson?.topics.find((x) => x.id === keys[0])?.title);
    return text(lineOf(d, keys[0])?.text);
  }
  if (code === d.content.targetLanguage) return text(dig(rootOf(d, section), ownKeys(section, keys)));
  if (code !== "en") return d.translations?.[code]?.strings[path] ?? "";
  if (section === "title") return d.content.title.source;
  if (section === "sentences") {
    const s = sentenceOf(d, keys[0]);
    if (keys[1] === "standard") return text(s?.source);
    return text(d.english?.sentences?.find((x) => x.id === keys[0])?.simple);
  }
  if (section === "glossary" && keys[1] === "localized") return text(d.glossary.terms.find((g) => g.id === keys[0])?.en);
  return text(dig((d.english as Box | undefined)?.[section], keys));
}

/** Whether a teacher may type over a line. The textbook's own title and the English word of a term are fixed. */
export function canType(d: Draft, code: string, path: string): boolean {
  if (code !== "en" || d.content.targetLanguage === "en") return true;
  if (path.startsWith("title/") || (path.startsWith("glossary/") && path.endsWith("/localized"))) return false;
  // The textbook's English: only a chapter read page by page has an explanation the teacher may reword.
  if (path.startsWith("sentences/") && path.endsWith("/standard")) return !!d.content.pages;
  return true;
}

/** Writes one line where that language is stored. Call it inside update(). */
export function setLine(d: Draft, code: string, path: string, value: string): void {
  const [section, ...keys] = path.split("/");
  if (SPOKEN.has(section)) {
    if (code !== "en") return editTranslation(d, code, path, value);
    if (!d.lesson) return;
    if (section === "speakers") d.lesson.speakers[keys[0] as "teacher" | "student"] = value;
    else if (section === "topics") { const x = d.lesson.topics.find((y) => y.id === keys[0]); if (x) x.title = value; }
    else { const l = lineOf(d, keys[0]); if (l) l.text = value; }
    return;
  }
  if (code === d.content.targetLanguage) return put(rootOf(d, section), ownKeys(section, keys), value);
  if (code !== "en") return editTranslation(d, code, path, value);
  if (!canType(d, code, path)) return;
  if (section === "sentences" && keys[1] === "standard") { const s = sentenceOf(d, keys[0]); if (s) s.source = value; return; }
  const key = section === "summary" ? "summary" : `${section}:${keys[0]}`;
  const need = needs(d).find((n) => n.key === key);
  if (need) editEnglish(d, need, (entry) => put(entry, section === "summary" ? keys : keys.slice(1), value));
}

export type Issue = {
  why: string;
  /** Settles it without changing the words. Call it inside update(). */
  fix?: (d: Draft) => void;
  /** What the button that settles it says. */
  label?: Key;
};

/** The first line of a piece of English that is wanted: where its problem is shown. */
function firstLeaf(value: unknown, path: string): string | undefined {
  if (typeof value === "string") return value.trim() ? path : undefined;
  if (Array.isArray(value)) return value.map((v, i) => firstLeaf(v, `${path}/${nameOf(v, i)}`)).find(Boolean);
  return Object.entries(value as Box).filter(([k]) => k !== "id").map(([k, v]) => firstLeaf(v, `${path}/${k}`)).find(Boolean);
}
const needPath = (n: Need) => (n.section === "sentences" ? `sentences/${n.id}/simple` : firstLeaf(n.shape, n.id ? `${n.section}/${n.id}` : n.section));

const resolveFlags = (d: Draft, ids: string[]) => { for (const f of d.flags) if (ids.includes(f.id)) f.resolved = true; };

function classIssues(d: Draft, out: Map<string, Issue>): void {
  for (const q of triageQueue(d)) {
    const p = d.content.paragraphs.find((x) => x.id === q.paragraphId);
    const sid = q.sentenceId ?? p?.sentences[0]?.id;
    const path = p?.kind === "equation" && p.equationId ? `equations/${p.equationId}/spoken/0` : sid ? `sentences/${sid}/standard` : undefined;
    if (!path) continue;
    const before = out.get(path);
    out.set(path, {
      why: [before?.why, shortId(q.messages.join(" · "))].filter(Boolean).join(" · "),
      fix: (x) => { before?.fix?.(x); resolveFlags(x, q.flagIds); if (q.sentenceId) verifySentence(x, q.sentenceId); },
    });
  }
  // A note about the chapter as a whole has no line of its own: it is listed on the Overview.
  for (const r of flagRows(d)) if (!r.resolved && !r.paragraphId) out.set(`note/${r.id}`, { why: shortId(r.message), fix: (x) => resolveFlags(x, [r.id]) });
  for (const g of d.glossary.terms) {
    if (g.status === "proposed") out.set(`glossary/${g.id}/localized`, { why: t("rvNewWord"), label: "rvAccept", fix: (x) => setTermStatus(x, g.id, "locked") });
  }
  if (outlineProblems(d.mindmap.nodes).length) {
    for (const n of d.mindmap.nodes) {
      const why = !n.label.trim() ? t("rvNoLabel") : n.label.length > 60 ? t("rvLongLabel") : !n.paragraphIds.length ? t("mapNoCitation") : "";
      if (why) out.set(`mindmap/${n.id}/label`, { why });
    }
  }
}

function englishIssues(d: Draft, out: Map<string, Issue>): void {
  const state = englishState(d);
  for (const n of needs(d)) {
    const why = state.missing.has(n.key) ? t("rvNoEnglish") : state.stale.has(n.key) ? t("rvEnglishOld") : "";
    const path = why ? needPath(n) : undefined;
    if (path) out.set(path, { why });
  }
}

/** What the audio lesson still needs; its lines are written in English. */
function lessonIssues(d: Draft, out: Map<string, Issue>): void {
  if (!d.lesson) return;
  for (const item of openItems(d.lesson)) {
    if (item.lineId) {
      const line = lineOf(d, item.lineId);
      out.set(`lesson/${item.lineId}/text`, item.kind === "check"
        ? { why: line?.check?.message ?? "", fix: (x) => { const l = lineOf(x, item.lineId!); if (l?.check) l.check.accepted = true; } }
        : { why: t("rvEmptyLine") });
    } else {
      out.set(`topics/${item.topicId}/title`, item.kind === "stale"
        ? { why: t("rvTopicStale"), label: "lsStillFits", fix: (x) => { const topic = x.lesson?.topics.find((y) => y.id === item.topicId); if (topic) delete topic.stale; } }
        : { why: t(item.kind === "missing" ? "rvTopicIdea" : "rvTopicUnwritten") });
    }
  }
}

function translationIssues(d: Draft, code: string, out: Map<string, Issue>, keep: (path: string) => boolean = () => true): void {
  const state = translationState(d, code);
  const flags = d.translations?.[code]?.flags ?? {};
  for (const [path, english] of state.source) {
    if (!keep(path)) continue;
    if (state.missing.has(path)) out.set(path, { why: t("rvNotMadeLine") });
    else if (state.stale.has(path)) out.set(path, { why: t("rvStaleLine"), fix: (x) => { const b = x.translations?.[code]; if (b) b.from[path] = madeFrom(english); } });
    else if (state.flagged.has(path)) out.set(path, { why: flags[path], fix: (x) => { delete x.translations?.[code]?.flags?.[path]; } });
  }
}

/** Everything still to look at in one language, by the path of the line it is shown on. */
export function issuesIn(d: Draft, code: string): Map<string, Issue> {
  const out = new Map<string, Issue>();
  if (code === d.content.targetLanguage) {
    classIssues(d, out);
    if (code === "en") lessonIssues(d, out);
    else if (d.lesson && (CHAPTER_LANGUAGES as readonly string[]).includes(code)) translationIssues(d, code, out, (p) => sectionOf(p) === "lesson");
  } else if (code === "en") {
    englishIssues(d, out);
    lessonIssues(d, out);
  } else translationIssues(d, code, out);
  return out;
}
