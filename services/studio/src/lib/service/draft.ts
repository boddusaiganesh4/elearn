import { and, asc, desc, eq, lte, or } from "drizzle-orm";
import { db } from "@/db";
import { chapters, commonsTerms, drafts, locks } from "@/db/schema";
import { ApiError, fail } from "@/lib/http";
import type { Actor } from "@/lib/auth/core";
import { errorsFor } from "@/lib/schemas";
import { activeLock, getChapterRow, toProject } from "@/lib/service/chapters";
import { env } from "@/lib/env";
import { allErrors, applySentenceStatus, approvalBlockers, citationErrors, lessonBlockers, lessonErrors, lessonSampleErrors, markerErrors, markVerified, mindmapErrors, sampleTextErrors } from "@/lib/service/draft-rules";
import { makeEnglish, makeTranslation, rewritePage, speakLine, writeLesson } from "@/lib/clients/pipeline";
import { applyEnglishRules } from "@/lib/english";
import { applyTranslationRules, CHAPTER_LANGUAGES, translationState } from "@/lib/translations";
import { applyLessonRules, lessonReady, openItems } from "@/lib/lesson";
import { aiProblem } from "@/lib/service/ai-problem";
import { UpstreamError } from "@/lib/upstream";
import type { Baseline, ChapterProject, Draft, LessonSpeaker, LockView, PageMode } from "@/lib/types";

const LEASE_MS = 10 * 60 * 1000;

export async function latestDraft(classCode: string, chapterId: string): Promise<Draft | null> {
  const [row] = await db
    .select()
    .from(drafts)
    .where(and(eq(drafts.classCode, classCode), eq(drafts.chapterId, chapterId)))
    .orderBy(desc(drafts.revision))
    .limit(1);
  return row ? withoutLegacy(row.body as unknown as Draft) : null;
}

/** Drafts approved before the second-reviewer step was removed carry a `review.secondReviewer`; the schema no longer allows it. */
function withoutLegacy(d: Draft): Draft {
  const review = d.review as Draft["review"] & { secondReviewer?: string };
  if (review && "secondReviewer" in review) {
    const { secondReviewer: _gone, ...rest } = review;
    return { ...d, review: rest };
  }
  return d;
}

export async function readDraft(classCode: string, chapterId: string): Promise<Draft> {
  await getChapterRow(classCode, chapterId);
  const draft = await latestDraft(classCode, chapterId);
  if (!draft) throw fail.notFound("This chapter has no draft yet. Upload a source and generate one.");
  return draft;
}

async function draftAt(classCode: string, chapterId: string, revision?: number | null): Promise<Draft | null> {
  const where = and(eq(drafts.classCode, classCode), eq(drafts.chapterId, chapterId), ...(revision ? [eq(drafts.revision, revision)] : []));
  // No recorded revision (chapters drafted before baselines were kept): the oldest stored draft is the AI's.
  const [row] = await db.select().from(drafts).where(where).orderBy(asc(drafts.revision)).limit(1);
  return row ? withoutLegacy(row.body as unknown as Draft) : null;
}

function toBaseline(d: Draft): Baseline {
  const sentences: Baseline["sentences"] = {};
  for (const p of d.content.paragraphs) for (const s of p.sentences) sentences[s.id] = { standard: s.standard, simple: s.simple };
  return { revision: d.revision, sentences };
}

/** The AI draft and the last published draft, as sentence texts. Either is absent when it does not exist. */
export async function baselines(classCode: string, chapterId: string): Promise<{ ai?: Baseline; published?: Baseline }> {
  const row = await getChapterRow(classCode, chapterId);
  if (!row.draftRevision) throw fail.notFound("This chapter has no draft yet. Upload a source and generate one.");
  const ai = await draftAt(classCode, chapterId, row.aiRevision);
  const published = row.publishedRevision ? await draftAt(classCode, chapterId, row.publishedRevision) : null;
  return { ...(ai ? { ai: toBaseline(ai) } : {}), ...(published ? { published: toBaseline(published) } : {}) };
}

/** The draft as last published: what learners have now (plan 5.5). 404 before the first publish. */
export async function publishedDraft(classCode: string, chapterId: string): Promise<Draft> {
  const row = await getChapterRow(classCode, chapterId);
  const d = row.publishedRevision ? await draftAt(classCode, chapterId, row.publishedRevision) : null;
  if (!d) throw fail.notFound("This chapter has not been published yet, so learners do not have it.");
  return d;
}

export const etag = (revision: number) => `"${revision}"`;

export function parseIfMatch(header: string | null): number {
  const m = /^(?:W\/)?"?(\d+)"?$/.exec((header ?? "").trim());
  if (!m) throw fail.validation("Send If-Match with the revision from your last read, in quotes.", [{ path: "If-Match", message: "is required" }]);
  return Number(m[1]);
}

// ---------------------------------------------------------------- lock

export async function acquireLock(classCode: string, chapterId: string, holder: unknown, actor?: Actor, takeOver = false): Promise<LockView> {
  const row = await getChapterRow(classCode, chapterId);
  if (typeof holder !== "string" || !holder.trim() || holder.length > 100) {
    throw fail.validation("holder must be a short id for this browser tab.", [{ path: "/holder", message: "is required" }]);
  }
  const now = new Date();
  const who = actor && actor.via === "session" ? { userId: actor.userId, userName: actor.name } : { userId: null, userName: null };
  const [lock] = await db
    .insert(locks)
    .values({ classCode, chapterId, holder, ...who, expiresAt: new Date(now.getTime() + LEASE_MS) })
    .onConflictDoUpdate({
      target: [locks.classCode, locks.chapterId],
      set: { holder, ...who, expiresAt: new Date(now.getTime() + LEASE_MS) },
      // A person may move their own lock to the window they are in now; nobody can take someone else's before it ends.
      setWhere: or(eq(locks.holder, holder), lte(locks.expiresAt, now), ...(takeOver && who.userId ? [eq(locks.userId, who.userId)] : [])),
    })
    .returning();
  if (!lock) {
    const current = await activeLock(classCode, chapterId);
    const by = current?.userName ? `${current.userName} has` : "Another editor has";
    throw fail.locked(
      `${by} this chapter open until ${current?.expiresAt.toISOString() ?? "later"}. You can take over after that.`,
      { holder: current?.holder, expiresAt: current?.expiresAt.toISOString(), ...(current?.userName ? { holderName: current.userName } : {}), ...(who.userId && current?.userId === who.userId ? { yours: true } : {}) },
    );
  }
  if (row.status === "draft_ready") await db.update(chapters).set({ status: "in_review", updatedAt: now }).where(and(eq(chapters.classCode, classCode), eq(chapters.chapterId, chapterId), eq(chapters.status, "draft_ready")));
  return { holder: lock.holder, expiresAt: lock.expiresAt.toISOString(), ...(lock.userName ? { holderName: lock.userName } : {}) };
}

export async function releaseLock(classCode: string, chapterId: string, holder: string | null) {
  await getChapterRow(classCode, chapterId);
  if (!holder) throw fail.validation("holder is required.", [{ path: "holder", message: "is required" }]);
  await db.delete(locks).where(and(eq(locks.classCode, classCode), eq(locks.chapterId, chapterId), eq(locks.holder, holder)));
}

// ---------------------------------------------------------------- save

const EDITABLE = ["draft_ready", "in_review", "approved", "built", "published"];

type EditHeaders = { ifMatch: string | null; holder: string | null };

/** The checks before any change made in the editor: the lock is ours, the chapter takes edits, the revision is the latest. */
async function editingAt(classCode: string, chapterId: string, headers: EditHeaders): Promise<number> {
  const row = await getChapterRow(classCode, chapterId);
  const lock = await activeLock(classCode, chapterId);
  if (!lock || !headers.holder || lock.holder !== headers.holder) {
    throw fail.locked(lock ? `Another editor holds this chapter until ${lock.expiresAt.toISOString()}.` : "Take the editing lock before saving.", {
      holder: lock?.holder,
      expiresAt: lock?.expiresAt.toISOString(),
    });
  }
  if (!row.draftRevision) throw fail.notFound("This chapter has no draft yet.");
  if (!EDITABLE.includes(row.status)) throw fail.conflict(`The draft cannot be edited while the chapter is ${row.status}.`);
  const expected = parseIfMatch(headers.ifMatch);
  if (expected !== row.draftRevision) throw fail.conflict(`Someone saved a newer revision (${row.draftRevision}). Reload before saving.`);
  return expected;
}

export async function saveDraft(classCode: string, chapterId: string, headers: EditHeaders, body: unknown): Promise<Draft> {
  const expected = await editingAt(classCode, chapterId, headers);
  const schemaErrors = errorsFor("draft.schema.json", body);
  if (schemaErrors.length) throw fail.validation("The draft does not match the draft schema.", schemaErrors);
  const next = body as Draft;
  const prev = await readDraft(classCode, chapterId);
  const errors = allErrors(prev, next);
  if (errors.length) throw fail.validation("Some edits are not allowed or are incomplete.", errors);
  return commitRevision(classCode, chapterId, expected, prev, next);
}

/** `made`: lesson topics the AI just wrote. `approvedBy`: the teacher who approves the lesson with this change. */
type LessonChange = { made?: string[]; approvedBy?: string };

/**
 * Store next as a new revision on top of expected; the chapter goes back to in_review (it needs approving again).
 * Every change goes through here, so this is where English and lesson topics that no longer match the text are marked
 * (lib/english.ts, lib/lesson.ts).
 */
function commitRevision(classCode: string, chapterId: string, expected: number, prev: Draft, next: Draft, made: string[] = [], lesson: LessonChange = {}, language: { machine?: string; approved?: string } = {}): Promise<Draft> {
  return db.transaction(async (tx) => {
    const [fresh] = await tx
      .select()
      .from(chapters)
      .where(and(eq(chapters.classCode, classCode), eq(chapters.chapterId, chapterId)))
      .for("update");
    if (fresh.draftRevision !== expected) throw fail.conflict(`Someone saved a newer revision (${fresh.draftRevision}). Reload before saving.`);
    const revision = fresh.draftRevision + 1;
    const ruled = applyTranslationRules(prev, applyLessonRules(prev, applyEnglishRules(prev, next, made), lesson.made), language);
    if (ruled.lesson && lesson.approvedBy) Object.assign(ruled.lesson, { approvedBy: lesson.approvedBy, approvedAt: new Date().toISOString() });
    const saved: Draft = { ...applySentenceStatus(prev, ruled), revision, review: { status: "in_review" } };
    await tx.insert(drafts).values({ classCode, chapterId, revision, body: saved as unknown as Record<string, unknown> });
    await tx
      .update(chapters)
      .set({ status: "in_review", draftRevision: revision, updatedAt: new Date() })
      .where(and(eq(chapters.classCode, classCode), eq(chapters.chapterId, chapterId)));
    return saved;
  });
}

// ---------------------------------------------------------------- one page again (Explain, Short, Skip)

const MODES: PageMode[] = ["explain", "short", "skip"];

/**
 * Change what students get from one page of the book. The pipeline makes that page's text, cards and questions again and
 * the result is stored as a new revision, under the same lock and If-Match rules as a save.
 */
export async function rewriteDraftPage(classCode: string, chapterId: string, page: number, headers: EditHeaders, body: unknown): Promise<Draft> {
  const mode = (body as { mode?: unknown } | null)?.mode as PageMode;
  if (!MODES.includes(mode)) throw fail.validation('mode must be "explain", "short" or "skip".', [{ path: "/mode", message: "unknown" }]);
  const expected = await editingAt(classCode, chapterId, headers);
  const prev = await readDraft(classCode, chapterId);
  if (!prev.content.pages?.some((p) => p.n === page)) throw fail.notFound("This chapter has no such page.");
  let next: Draft;
  try {
    next = (await rewritePage(prev.draftId, page, { mode, draft: prev })).draft;
  } catch (e) {
    // 404: the pipeline no longer has what it read from the pages. validation_failed: it says why in words a teacher can use.
    if (e instanceof UpstreamError && e.problem.status === 404) throw fail.notFound(e.problem.detail ?? "This page can no longer be made again.");
    if (e instanceof UpstreamError && e.problem.code === "validation_failed") throw fail.validation(e.problem.detail ?? "This page cannot be changed.");
    throw aiProblem(e, "page");
  }
  const schemaErrors = errorsFor("draft.schema.json", next);
  const errors = schemaErrors.length ? schemaErrors : [...citationErrors(next), ...mindmapErrors(next), ...markerErrors(next)];
  if (errors.length) throw new ApiError(422, "schema_mismatch", "The AI did not return a usable page. Try again.", { errors });
  return commitRevision(classCode, chapterId, expected, prev, next);
}

// ---------------------------------------------------------------- English beside the class language

/** Write the English that is missing or out of date with the AI; only draft.english changes. */
export async function makeDraftEnglish(classCode: string, chapterId: string, headers: EditHeaders): Promise<Draft> {
  const expected = await editingAt(classCode, chapterId, headers);
  const prev = await readDraft(classCode, chapterId);
  if (prev.content.targetLanguage === "en") throw fail.validation("This chapter is already in English.");
  let result: { draft: Draft; made: string[] };
  try {
    result = await makeEnglish(prev.draftId, prev);
  } catch (e) {
    throw aiProblem(e, "English");
  }
  if (!result.made.length) throw new ApiError(422, "schema_mismatch", "The AI did not return usable English. Try again or write it yourself.");
  const next: Draft = { ...prev, english: result.draft.english };
  const errors = errorsFor("draft.schema.json", next);
  if (errors.length) throw new ApiError(422, "schema_mismatch", "The AI did not return usable English. Try again.", { errors });
  return commitRevision(classCode, chapterId, expected, prev, next, result.made);
}

// ---------------------------------------------------------------- more languages

function languageOf(code: string): string {
  if (!(CHAPTER_LANGUAGES as readonly string[]).includes(code)) throw fail.notFound("The app does not offer that language.");
  return code;
}

/**
 * Make a language, or bring it up to date: the AI writes the lines that are missing or whose English changed. For the
 * class language that is only the voice lesson, because the rest of the chapter is already written in it.
 */
export async function makeDraftTranslation(classCode: string, chapterId: string, code: string, headers: EditHeaders): Promise<Draft> {
  const language = languageOf(code);
  const expected = await editingAt(classCode, chapterId, headers);
  const prev = await readDraft(classCode, chapterId);
  let result: { draft: Draft; made: string[] };
  try {
    result = await makeTranslation(prev.draftId, language, prev);
  } catch (e) {
    if (e instanceof UpstreamError && e.problem.code === "validation_failed") throw fail.validation(e.problem.detail ?? "This language cannot be made yet.");
    throw aiProblem(e, "translation");
  }
  const block = result.draft.translations?.[language];
  const before = translationState(prev, language);
  if (!block || (!result.made.length && before.missing.size + before.stale.size > 0)) {
    throw new ApiError(422, "schema_mismatch", "The AI did not return a usable translation. Try again or write it yourself.");
  }
  const next: Draft = { ...prev, translations: { ...prev.translations, [language]: block } };
  const errors = errorsFor("draft.schema.json", next);
  if (errors.length) throw new ApiError(422, "schema_mismatch", "The AI did not return a usable translation. Try again.", { errors });
  return commitRevision(classCode, chapterId, expected, prev, next, [], {}, { machine: language });
}

/** Take a language off the chapter. A version already published keeps it until the chapter is published again. */
export async function removeDraftTranslation(classCode: string, chapterId: string, code: string, headers: EditHeaders): Promise<Draft> {
  const language = languageOf(code);
  const expected = await editingAt(classCode, chapterId, headers);
  const prev = await readDraft(classCode, chapterId);
  if (!prev.translations?.[language]) throw fail.notFound("The chapter does not have that language.");
  const { [language]: _gone, ...rest } = prev.translations;
  const next: Draft = { ...prev, translations: rest };
  if (!Object.keys(rest).length) delete next.translations;
  return commitRevision(classCode, chapterId, expected, prev, next);
}

/** The signed-in teacher approves one language. Their name is recorded; any later change to its lines removes it. */
export async function approveDraftTranslation(classCode: string, chapterId: string, code: string, headers: EditHeaders, actor?: Actor): Promise<Draft> {
  const language = languageOf(code);
  if (!isAccount(actor)) throw new ApiError(403, "forbidden", "Sign in with your own account to approve.");
  const expected = await editingAt(classCode, chapterId, headers);
  const prev = await readDraft(classCode, chapterId);
  const block = prev.translations?.[language];
  if (!block) throw fail.notFound("The chapter does not have that language.");
  const state = translationState(prev, language);
  const open = [...state.missing, ...state.stale];
  if (!state.source.size) throw fail.validation("There is nothing to approve in this language yet.");
  if (open.length) {
    throw fail.validation(`${open.length} line${open.length === 1 ? " is" : "s are"} missing or out of date. Make them first.`, open.slice(0, 20).map((path) => ({ path: `/translations/${language}/${path}`, message: "is missing or out of date" })));
  }
  const { flags: _read, ...lines } = block;
  const next: Draft = { ...prev, translations: { ...prev.translations, [language]: { ...lines, checked: true, checkedBy: actor.name, checkedAt: new Date().toISOString() } } };
  return commitRevision(classCode, chapterId, expected, prev, next, [], {}, { approved: language });
}

// ---------------------------------------------------------------- the audio lesson

const ENGLISH_FIRST = "Check the English first. The audio lesson is written from the English of the chapter.";

/** "plan" starts a new lesson with empty parts; "write" writes one part. The editor asks for the parts one after another. */
export async function writeDraftLesson(classCode: string, chapterId: string, headers: EditHeaders, body: unknown): Promise<Draft> {
  const b = (body ?? {}) as { step?: unknown; topicId?: unknown };
  if (b.step !== "plan" && b.step !== "write") throw fail.validation('step must be "plan" or "write".', [{ path: "/step", message: "unknown" }]);
  const expected = await editingAt(classCode, chapterId, headers);
  const prev = await readDraft(classCode, chapterId);
  if (!lessonReady(prev)) throw fail.validation(ENGLISH_FIRST);
  const topicId = b.step === "write" ? String(b.topicId ?? "") : undefined;
  if (topicId !== undefined && !prev.lesson?.topics.some((t) => t.id === topicId)) {
    throw fail.validation("The lesson has no such part.", [{ path: "/topicId", message: "not found" }]);
  }
  let made: Draft;
  try {
    made = (await writeLesson(prev.draftId, { draft: prev, step: b.step, ...(topicId ? { topicId } : {}) })).draft;
  } catch (e) {
    if (e instanceof UpstreamError && e.problem.code === "validation_failed") throw fail.validation(e.problem.detail ?? "The lesson cannot be made yet.");
    throw aiProblem(e, "lesson");
  }
  const next: Draft = { ...prev, lesson: made.lesson };
  const errors = [...errorsFor("draft.schema.json", next), ...(next.lesson ? lessonErrors(next) : [{ path: "/lesson", message: "is missing" }])];
  if (errors.length) throw new ApiError(422, "schema_mismatch", "The AI did not return a usable lesson. Try again.", { errors });
  return commitRevision(classCode, chapterId, expected, prev, next, [], { made: topicId ? [topicId] : next.lesson!.topics.map((t) => t.id) });
}

/** The signed-in teacher approves the lesson. Their name is recorded; any later change to the lesson removes it. */
export async function approveDraftLesson(classCode: string, chapterId: string, headers: EditHeaders, actor?: Actor): Promise<Draft> {
  if (!isAccount(actor)) throw new ApiError(403, "forbidden", "Sign in with your own account to approve.");
  const expected = await editingAt(classCode, chapterId, headers);
  const prev = await readDraft(classCode, chapterId);
  if (!prev.lesson) throw fail.validation("This chapter has no audio lesson yet.");
  const blockers = [...lessonBlockers(openItems(prev.lesson)), ...(env().allowSampleText ? [] : lessonSampleErrors(prev))];
  if (blockers.length) throw fail.validation("Look at the marked lines before approving the lesson.", blockers.slice(0, 20));
  return commitRevision(classCode, chapterId, expected, prev, prev, [], { approvedBy: actor.name });
}

/** One line, spoken. The words come from the caller, so the teacher can hear a line before it is saved. */
export async function hearLessonLine(classCode: string, chapterId: string, body: unknown): Promise<{ type: string; data: ArrayBuffer }> {
  await getChapterRow(classCode, chapterId);
  const b = (body ?? {}) as { text?: unknown; speaker?: unknown; take?: unknown; language?: unknown };
  const language = b.language === undefined ? "en" : String(b.language);
  const text = str(b.text, 600);
  const take = b.take === undefined ? 1 : Number(b.take);
  const errs = [
    ...(!text ? [{ path: "/text", message: "is required (at most 600 characters)" }] : []),
    ...(b.speaker !== "teacher" && b.speaker !== "student" ? [{ path: "/speaker", message: "must be teacher or student" }] : []),
    ...(!Number.isInteger(take) || take < 1 || take > 99 ? [{ path: "/take", message: "must be 1 to 99" }] : []),
    ...(language !== "en" && !(CHAPTER_LANGUAGES as readonly string[]).includes(language) ? [{ path: "/language", message: "is not a language of the app" }] : []),
  ];
  if (errs.length) throw fail.validation("That line cannot be spoken.", errs);
  try {
    return await speakLine({ text: text!, speaker: b.speaker as LessonSpeaker, take, ...(language !== "en" ? { language } : {}) });
  } catch (e) {
    throw aiProblem(e, "recording");
  }
}

// ---------------------------------------------------------------- quick edits (from Insights)

export type QuickEdit =
  | { kind: "qa_add"; questions: string[]; answer: string; paragraphIds: string[] }
  | { kind: "quiz_note"; quizId: string; optionId: string; note: string }
  | { kind: "flashcard_add"; quizId: string; front: string; back: string }
  | { kind: "glossary_add"; commonsTermId: string };

const str = (v: unknown, max: number) => (typeof v === "string" && v.trim() && v.length <= max ? v.trim() : null);

function slugFrom(text: string, taken: Set<string>, prefix = "asked"): string {
  const base = (`${prefix}-` + text.normalize("NFKD").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "")).slice(0, 48).replace(/-+$/, "") || prefix;
  let id = base;
  for (let i = 2; taken.has(id); i++) id = `${base}-${i}`;
  return id;
}

/** The paragraphs that use a term: the English word in the source text, or the translation in the class-language text. */
function paragraphsUsing(d: Draft, en: string, localized: string): string[] {
  const e = en.toLocaleLowerCase();
  const l = localized.normalize("NFC");
  return d.content.paragraphs
    .filter((p) => p.sentences.some((s) => s.source.toLocaleLowerCase().includes(e) || s.standard.normalize("NFC").includes(l) || s.simple.normalize("NFC").includes(l)))
    .map((p) => p.id);
}

/**
 * A small edit made without opening the editor: from Insights a Q&A item, a note for a wrong quiz option or a review
 * flashcard; from Glossary Commons a shared term.
 * It becomes a new revision like any save, so it is refused while someone has the chapter open (423), and a published chapter
 * goes back to review: learners keep the published version until it is approved and published again.
 */
export async function quickEdit(classCode: string, chapterId: string, body: unknown): Promise<Draft> {
  const row = await getChapterRow(classCode, chapterId);
  if (!row.draftRevision) throw fail.notFound("This chapter has no draft yet.");
  if (!EDITABLE.includes(row.status)) throw fail.conflict(`The draft cannot be edited while the chapter is ${row.status}.`);
  const lock = await activeLock(classCode, chapterId);
  if (lock) {
    const by = lock.userName ? `${lock.userName} has` : "Someone has";
    throw fail.locked(`${by} this chapter open in the editor until ${lock.expiresAt.toISOString()}. Make the change there, or try again later.`, {
      holder: lock.holder, expiresAt: lock.expiresAt.toISOString(), ...(lock.userName ? { holderName: lock.userName } : {}),
    });
  }
  const prev = await readDraft(classCode, chapterId);
  const next: Draft = structuredClone(prev);
  const b = (body ?? {}) as Record<string, unknown>;
  const valid = new Set(prev.content.paragraphs.map((p) => p.id));

  if (b.kind === "qa_add") {
    const questions = Array.isArray(b.questions) ? b.questions.map((q) => str(q, 500)).filter((q): q is string => !!q) : [];
    const answer = str(b.answer, 1000);
    const cites = Array.isArray(b.paragraphIds) ? [...new Set(b.paragraphIds.filter((p): p is string => typeof p === "string" && valid.has(p)))] : [];
    const errs = [
      ...(questions.length < 2 || questions.length > 6 ? [{ path: "/questions", message: "give 2 to 6 ways to ask it" }] : []),
      ...(!answer ? [{ path: "/answer", message: "is required (at most 1000 characters)" }] : []),
      ...(!cites.length ? [{ path: "/paragraphIds", message: "cite at least one paragraph of this chapter" }] : []),
    ];
    if (errs.length) throw fail.validation("The Q&A item is incomplete.", errs);
    next.qa.items.push({ id: slugFrom(questions[0], new Set(prev.qa.items.map((x) => x.id))), questions, answer: answer!, paragraphIds: cites });
  } else if (b.kind === "quiz_note") {
    const item = next.study.quiz.find((q) => q.id === b.quizId);
    if (!item) throw fail.validation("That quiz question is not in the latest draft.", [{ path: "/quizId", message: "not found" }]);
    const option = item.options.find((o) => o.id === b.optionId);
    if (!option || option.id === item.correctOptionId) throw fail.validation("Pick a wrong option of that question.", [{ path: "/optionId", message: "must be a wrong option" }]);
    const note = typeof b.note === "string" ? b.note.trim() : "";
    if (note.length > 300) throw fail.validation("The note can be at most 300 characters.", [{ path: "/note", message: "at most 300 characters" }]);
    if (note) option.ifChosen = note;
    else delete option.ifChosen;
  } else if (b.kind === "flashcard_add") {
    const item = prev.study.quiz.find((q) => q.id === b.quizId);
    if (!item) throw fail.validation("That quiz question is not in the latest draft.", [{ path: "/quizId", message: "not found" }]);
    const front = str(b.front, 500);
    const back = str(b.back, 1000);
    const errs = [
      ...(!front ? [{ path: "/front", message: "is required (at most 500 characters)" }] : []),
      ...(!back ? [{ path: "/back", message: "is required (at most 1000 characters)" }] : []),
    ];
    if (errs.length) throw fail.validation("The flashcard is incomplete.", errs);
    next.study.flashcards.push({ id: slugFrom(item.id, new Set(prev.study.flashcards.map((x) => x.id)), "review"), front: front!, back: back!, paragraphIds: [...item.paragraphIds] });
  } else if (b.kind === "glossary_add") {
    const [term] = typeof b.commonsTermId === "string" ? await db.select().from(commonsTerms).where(eq(commonsTerms.id, b.commonsTermId)) : [];
    if (!term) throw fail.validation("That shared term no longer exists.", [{ path: "/commonsTermId", message: "not found" }]);
    if (term.language !== prev.content.targetLanguage) throw fail.validation("That term is in a different language from this chapter.", [{ path: "/commonsTermId", message: "language does not match" }]);
    if (prev.glossary.terms.some((x) => x.en.toLocaleLowerCase() === term.en.toLocaleLowerCase())) throw fail.conflict(`This chapter's glossary already has "${term.en}".`);
    const paragraphIds = paragraphsUsing(prev, term.en, term.localized);
    if (!paragraphIds.length) throw fail.validation(`This chapter does not use "${term.en}" or "${term.localized}", so there is no paragraph to attach it to.`);
    // It arrives as a proposal: the teacher of this chapter decides whether to lock it.
    next.glossary.terms.push({ id: slugFrom(term.en, new Set(prev.glossary.terms.map((x) => x.id)), "shared"), en: term.en, localized: term.localized, definition: term.definition, example: term.example, status: "proposed", paragraphIds });
  } else {
    throw fail.validation('kind must be "qa_add", "quiz_note", "flashcard_add" or "glossary_add".', [{ path: "/kind", message: "unknown" }]);
  }

  const schemaErrors = errorsFor("draft.schema.json", next);
  if (schemaErrors.length) throw fail.validation("The change does not fit the draft schema.", schemaErrors);
  const errors = allErrors(prev, next);
  if (errors.length) throw fail.validation("The change is not allowed.", errors);
  return commitRevision(classCode, chapterId, row.draftRevision, prev, next);
}

// ---------------------------------------------------------------- approve

const isAccount = (actor?: Actor): actor is Actor => !!actor && actor.via === "session";

/**
 * The signed-in person approves. The name on the approval is always theirs, whatever the body says.
 */
export async function approve(classCode: string, chapterId: string, actor?: Actor): Promise<Draft> {
  if (!isAccount(actor)) throw new ApiError(403, "forbidden", "Sign in with your own account to approve.");
  const row = await getChapterRow(classCode, chapterId);
  if (row.status !== "in_review" && row.status !== "draft_ready") throw fail.conflict(`Only a draft in review can be approved, and this chapter is ${row.status}.`);
  const approvedBy = actor.name;
  const current = await readDraft(classCode, chapterId);
  const samples = env().allowSampleText ? [] : sampleTextErrors(current);
  if (samples.length) {
    throw fail.validation(
      `Students would see sample text from the test AI in ${samples.length} place${samples.length === 1 ? "" : "s"} . Edit the text, or make the chapter again with the real AI.`,
      samples.slice(0, 20),
    );
  }
  const blockers = approvalBlockers(current);
  if (blockers.length) throw fail.validation("Fix or resolve the flagged items before approving.", blockers);

  return db.transaction(async (tx) => {
    const [fresh] = await tx
      .select()
      .from(chapters)
      .where(and(eq(chapters.classCode, classCode), eq(chapters.chapterId, chapterId)))
      .for("update");
    if (fresh.draftRevision !== current.revision) throw fail.conflict("The draft changed while approving. Reload and try again.");
    const revision = fresh.draftRevision + 1;
    const approved: Draft = {
      ...markVerified(current),
      revision,
      review: { status: "approved", approvedBy, approvedAt: new Date().toISOString() },
    };
    await tx.insert(drafts).values({ classCode, chapterId, revision, body: approved as unknown as Record<string, unknown> });
    await tx
      .update(chapters)
      .set({ status: "approved", draftRevision: revision, approval: { revision, approvedByUserId: actor.userId }, updatedAt: new Date() })
      .where(and(eq(chapters.classCode, classCode), eq(chapters.chapterId, chapterId)));
    return approved;
  });
}

export async function projectOf(classCode: string, chapterId: string): Promise<ChapterProject> {
  return toProject(await getChapterRow(classCode, chapterId));
}
