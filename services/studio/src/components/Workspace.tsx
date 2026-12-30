"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { Breadcrumb } from "@/components/ui";
import { classCrumbs } from "@/lib/web/groups";
import { t, type Key } from "@/i18n";
import { PageProblem } from "@/components/Blank";
import { CopyNotice } from "@/components/CopyNotice";
import { ErrorAlert, Loading, statusLabel, fmtTime, DictateNote } from "@/components/common";
import { type ReviewView, AudioScript, FlashcardEditor, GlossaryEditor, MindmapEditor, QaEditor, QuizEditor, SummaryEditor, TablesEditor, TextEditor } from "@/components/editors";
import { FigureBase } from "@/components/FigureImage";
import { JumpContext } from "@/components/ParagraphPicker";
import { Preview } from "@/components/Preview";
import { BookProvider, pageBase } from "@/components/PageViewer";
import { PagesEditor } from "@/components/tabs/Pages";
import { LessonEditor, type LessonProgress } from "@/components/tabs/Lesson";
import { applyEnglishRules, englishState } from "@/lib/english";
import { applyTranslationRules, CHAPTER_LANGUAGES, inLanguage, ownName, translationState } from "@/lib/translations";
import { applyLessonRules, lessonApproved } from "@/lib/lesson";
import { canRestart, RestartChapter } from "@/components/RestartChapter";
import { SourcesStep } from "@/components/Steps";
import { PipelineView } from "@/components/PipelineView";
import { SourceViewer } from "@/components/SourceViewer";
import { ReviewTable } from "@/components/ReviewTable";
import { PublishStep, type PublishBody } from "@/components/PublishStep";
import { ApproveStep, type LanguageCard } from "@/components/flow/ApproveStep";
import { BuildStep } from "@/components/flow/BuildStep";
import { Art, coverFrom, subjectCover } from "@/components/flow/Cover";
import { ActionBar, BackButton, FlowHero, Journey } from "@/components/flow/Frame";
import { LiveStep } from "@/components/flow/LiveStep";
import { PreviewStep } from "@/components/flow/PreviewStep";
import { ReviewStep, type ReviewSection } from "@/components/flow/ReviewStep";
import type { PublishResult } from "@/lib/service/publish";
import { Icon, type IconName } from "@/components/icons";
import { languageName } from "@/lib/languages";
import { api, ApiProblem, chapterPath, get, messageOf, post } from "@/lib/web/api";
import { canView, hasDraftText, stepsDone, VIEWS, viewOf, type View } from "@/lib/web/flow";
import { withEnglish } from "@/lib/web/english";
import { flagRows, openBlockers } from "@/lib/web/flags";
import { flagSentence, stepQueue, triageQueue, verifySentence } from "@/lib/web/review";
import { outlineProblems } from "@/lib/web/outline";
import { tabHolder } from "@/lib/web/session";
import { setQuery, useUrlParam } from "@/lib/web/urlState";
import { useSizeClass } from "@/lib/web/sizeClass";
import { classRoleOf, useMe } from "@/lib/web/me";
import type { Baselines, ChapterProject, ClassView, Draft, PageMode, SourceView } from "@/lib/types";

/** The sections of the checking screen. The last four are older names that links may still carry. */
const TABS = ["overview", "preview", "text", "mindmap", "flashcards", "quiz", "summary", "glossary", "lesson", "qa", "pages", "english", "audio", "tables"] as const;
type Tab = (typeof TABS)[number];
const OLD_NAMES: Partial<Record<Tab, ReviewSection>> = { english: "text", audio: "lesson", tables: "summary" };
type SaveState = "saved" | "saving" | "unsaved" | "blocked" | "conflict" | { error: string };
/** `yours`: the same person holds it, in another window or on another computer. */
type LockState = { mine: boolean; expiresAt?: string; holderName?: string; yours?: boolean };
const lockedBy = (e: ApiProblem): LockState => ({ mine: false, expiresAt: e.problem.expiresAt as string | undefined, holderName: e.problem.holderName as string | undefined, yours: e.problem.yours === true });

const STEP_PARAM = ["", ...VIEWS] as const;

/** Which other languages a build would carry: only the approved ones. */
function languageNotes(draft: Draft): string[] {
  const codes = CHAPTER_LANGUAGES.filter((c) => draft.translations?.[c]);
  const ready = codes.filter((c) => translationState(draft, c).checked);
  const left = codes.filter((c) => !ready.includes(c));
  return [
    ...(ready.length ? [t("lgIncluded", { names: ready.map(ownName).join(", ") })] : []),
    ...(left.length ? [t("lgLeftOut", { names: left.map(ownName).join(", ") })] : []),
  ];
}

export function Workspace({ classCode, chapterId }: { classCode: string; chapterId: string }) {
  const base = chapterPath(classCode, chapterId);
  const me = useMe();
  const isReviewer = classRoleOf(me, classCode) === "reviewer";
  const [chapter, setChapter] = useState<ChapterProject | null>(null);
  const [cls, setCls] = useState<ClassView | null>(null);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [error, setError] = useState<unknown>(null);
  const [askedStep] = useUrlParam<(typeof STEP_PARAM)[number]>("step", STEP_PARAM, "");
  const query = useSearchParams();
  // A link to a sentence or a part of the chapter (from Insights, say) means the review screen.
  const deep = query.has("tab") || query.has("sentence") || query.has("paragraph") || query.has("panel");
  const [tab, setTab] = useUrlParam<Tab>("tab", TABS, "overview");
  // "class" shows the chapter as it is written; another code shows that language beside the English.
  const [askedLang, setLanguage] = useUrlParam<string>("lang", ["class", "en", ...CHAPTER_LANGUAGES], "class");
  const [translating, setTranslating] = useState<string | null>(null);
  const size = useSizeClass();
  const wide = size !== "compact" && size !== "medium";
  // Beside the section by default where there is room for it.
  const [phoneOn, setPhoneOn] = useState(() => typeof window !== "undefined" && !!window.matchMedia?.("(min-width: 1281px)").matches);
  const [just, setJust] = useState(false);
  const [level, setLevel] = useState<"standard" | "simple">("standard");
  const [baselines, setBaselines] = useState<Baselines | null>(null);
  const [compare, setCompare] = useState<ReviewView["compare"]>("ai");
  const [lensOn, setLensOn] = useState(false);
  const [changedOnly, setChangedOnly] = useState(false);
  const [target, setTarget] = useState<string | undefined>();
  const [save, setSave] = useState<SaveState>("saved");
  const [lock, setLock] = useState<LockState>({ mine: false });
  const [editing, setEditing] = useState(false);
  const [busy, setBusy] = useState(false);
  const [remaking, setRemaking] = useState<number | null>(null);
  const [writingEnglish, setWritingEnglish] = useState(false);
  const [lessonAt, setLessonAt] = useState<LessonProgress | null>(null);
  const [approvingLesson, setApprovingLesson] = useState(false);
  const [published, setPublished] = useState<PublishResult | null>(null);
  const [sources, setSources] = useState<SourceView[]>([]);
  const [viewing, setViewing] = useState<SourceView | null>(null);
  const [viewOpen, setViewOpen] = useState(false);
  const openViewer = (src: SourceView) => { setViewing(src); setViewOpen(true); };
  // True from the moment drafting is seen until the teacher opens the draft, so the pipeline view can finish its pages.
  const [watching, setWatching] = useState(false);

  const draftRef = useRef<Draft | null>(null);
  const revRef = useRef(0);
  const dirty = useRef(0);
  const saving = useRef(false);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const holder = useRef("");

  const status = chapter?.status;
  if (status === "drafting" && !watching) setWatching(true);
  if (watching && status && !["drafting", "draft_ready", "in_review"].includes(status)) setWatching(false);
  const processing = status === "drafting" || (watching && (status === "draft_ready" || status === "in_review"));
  const reviewable = status === "draft_ready" || status === "in_review";
  const canEdit = (reviewable || editing) && !isReviewer;
  const readOnly = !canEdit || !lock.mine || remaking !== null || writingEnglish || lessonAt !== null || approvingLesson || translating !== null;
  const written = draft?.content.targetLanguage ?? "";
  const language = (tab === "english" || askedLang === "en") && written !== "en" ? "en" : askedLang !== written && draft?.translations?.[askedLang] ? askedLang : "class";
  // A link to a sentence or a paragraph means the reading section.
  const section: ReviewSection = tab === "overview" && (query.has("sentence") || query.has("paragraph")) ? "text" : OLD_NAMES[tab] ?? (tab as ReviewSection);
  const view: View = processing ? "draft" : chapter ? viewOf(askedStep || (deep ? "review" : ""), chapter) : "sources";
  const hasDraft = !!draft && !processing && !!chapter && hasDraftText(chapter);
  /** Opens a step; "" is wherever the chapter is. */
  const goStep = (step: View | "") => { setQuery({ step: step || null, tab: null, lang: null, panel: null, sentence: null, paragraph: null }, { push: true }); };
  // In braces: newer browsers give back a promise from scrollTo, which React would then call as the effect's clean-up.
  useEffect(() => { window.scrollTo?.(0, 0); }, [view]);

  // ---------------------------------------------------------------- loading
  const loadChapter = useCallback(async () => {
    try { setChapter(await get<ChapterProject>(base)); } catch (e) { setError(e); }
  }, [base]);

  const loadDraft = useCallback(async () => {
    try {
      const r = await api<Draft>(`${base}/draft`);
      draftRef.current = r.data;
      revRef.current = r.data.revision;
      setDraft(r.data);
    } catch (e) { if (!(e instanceof ApiProblem && e.code === "not_found")) setError(e); }
  }, [base]);

  useEffect(() => {
    holder.current = tabHolder();
    // eslint-disable-next-line react-hooks/set-state-in-effect -- fetch on mount
    void loadChapter();
    get<ClassView>(`/v1/classes/${classCode}`).then(setCls).catch(setError);
  }, [loadChapter, classCode]);

  useEffect(() => {
    if (status === "drafting" || status === "building") {
      const id = setInterval(() => void loadChapter(), 2000);
      return () => clearInterval(id);
    }
  }, [status, loadChapter]);

  const sourceCount = chapter?.sourceIds.length ?? 0;
  useEffect(() => {
    if (!sourceCount) return;
    get<SourceView[]>(`${base}/sources`).then(setSources).catch(() => setSources([]));
  }, [base, sourceCount]);
  // ?view=source (from the class board) opens the uploaded file as soon as the list is here.
  const asked = useRef(false);
  useEffect(() => {
    if (asked.current || !sources.length) return;
    asked.current = true;
    if (new URLSearchParams(window.location.search).get("view") !== "source") return;
    const file = [...sources].reverse().find((x) => x.filename && x.kind && x.kind !== "txt");
    // eslint-disable-next-line react-hooks/set-state-in-effect -- open once, when the list has loaded
    if (file) { setViewing(file); setViewOpen(true); setQuery({ view: null }); }
  }, [sources]);

  const revision = chapter?.draftRevision ?? 0;
  const hasDraftNow = !!status && !["created", "sources_added", "drafting", "failed"].includes(status);
  useEffect(() => {
    if (!hasDraftNow) return;
    get<Baselines>(`${base}/draft/baselines`).then(setBaselines).catch(() => setBaselines(null));
  }, [base, status, hasDraftNow]);
  useEffect(() => {
    if (status && !["created", "sources_added", "drafting", "failed"].includes(status) && revision !== revRef.current && saving.current === false && dirty.current === 0) void loadDraft();
  }, [status, revision, loadDraft]);

  useEffect(() => {
    const s = new URLSearchParams(window.location.search).get("sentence");
    // eslint-disable-next-line react-hooks/set-state-in-effect -- jump to ?sentence= once the draft has loaded
    if (s && draft) { setTarget(s); setTimeout(() => document.getElementById(`sent-${s}`)?.scrollIntoView({ block: "center" }), 50); }
  }, [draft === null]); // eslint-disable-line react-hooks/exhaustive-deps

  // ---------------------------------------------------------------- lock lease
  const acquire = useCallback(async (takeOver?: boolean) => {
    try {
      const l = await post<{ expiresAt: string }>(`${base}/lock`, { holder: holder.current, ...(takeOver === true ? { takeOver: true } : {}) });
      setLock({ mine: true, expiresAt: l.expiresAt });
    } catch (e) {
      if (e instanceof ApiProblem && e.code === "locked") setLock(lockedBy(e));
      else setError(e);
    }
  }, [base]);

  useEffect(() => {
    if (!canEdit || !draft) return;
    void acquire();
    const id = setInterval(() => void acquire(), 60 * 1000);
    const release = () => { void fetch(`${base}/lock?holder=${holder.current}`, { method: "DELETE", keepalive: true, credentials: "same-origin", headers: { "X-Studio-Client": "web" } }); };
    window.addEventListener("pagehide", release);
    return () => { clearInterval(id); window.removeEventListener("pagehide", release); release(); };
  }, [canEdit, draft !== null, acquire, base]); // eslint-disable-line react-hooks/exhaustive-deps

  // ---------------------------------------------------------------- autosave with If-Match
  const doSave = useCallback(async () => {
    const d = draftRef.current;
    if (!d || saving.current || dirty.current === 0) return;
    if (outlineProblems(d.mindmap.nodes).length) return setSave("blocked");
    saving.current = true;
    const mark = dirty.current;
    setSave("saving");
    try {
      const r = await api<Draft>(`${base}/draft`, { method: "PUT", json: d, headers: { "If-Match": `"${revRef.current}"`, "X-Lock-Holder": holder.current } });
      revRef.current = r.data.revision;
      if (dirty.current === mark) { dirty.current = 0; draftRef.current = r.data; setDraft(r.data); setSave("saved"); }
      else { draftRef.current = { ...draftRef.current!, revision: r.data.revision }; setSave("unsaved"); schedule(); }
      void loadChapter();
    } catch (e) {
      if (e instanceof ApiProblem && e.code === "conflict") setSave("conflict");
      else if (e instanceof ApiProblem && e.code === "locked") { setLock(lockedBy(e)); setSave({ error: messageOf(e) }); }
      else setSave({ error: messageOf(e) });
    } finally { saving.current = false; }
  }, [base, loadChapter]); // eslint-disable-line react-hooks/exhaustive-deps

  function schedule() {
    clearTimeout(timer.current);
    timer.current = setTimeout(() => void doSave(), 1200);
  }

  function update(fn: (d: Draft) => void) {
    if (readOnly || !draftRef.current) return;
    const edit = structuredClone(draftRef.current);
    fn(edit);
    // The same rules the server applies, so the screen shows at once which English and which lesson parts no longer match.
    const next = applyTranslationRules(draftRef.current, applyLessonRules(draftRef.current, applyEnglishRules(draftRef.current, edit)));
    draftRef.current = next;
    setDraft(next);
    dirty.current++;
    setSave("unsaved");
    schedule();
  }

  async function flush() {
    clearTimeout(timer.current);
    while (saving.current) await new Promise((r) => setTimeout(r, 100));
    await doSave();
  }

  /** Make one page again. The server stores the result as a new revision, so our own edits are saved first. */
  async function rewritePage(page: number, mode: PageMode) {
    if (readOnly) return;
    setRemaking(page);
    try {
      await flush();
      if (dirty.current) throw new Error("Unsaved changes");
      const r = await api<Draft>(`${base}/draft/pages/${page}`, { method: "POST", json: { mode }, headers: { "If-Match": `"${revRef.current}"`, "X-Lock-Holder": holder.current } });
      draftRef.current = r.data;
      revRef.current = r.data.revision;
      setDraft(r.data);
      setSave("saved");
      void loadChapter();
    } finally { setRemaking(null); }
  }

  /** Write the missing and out-of-date English with the AI. Our own edits are saved first; the result is a new revision. */
  async function writeEnglish() {
    if (readOnly) return;
    setWritingEnglish(true);
    try {
      await flush();
      if (dirty.current) throw new Error(t("unsaved"));
      const r = await api<Draft>(`${base}/draft/english`, { method: "POST", headers: { "If-Match": `"${revRef.current}"`, "X-Lock-Holder": holder.current } });
      draftRef.current = r.data;
      revRef.current = r.data.revision;
      setDraft(r.data);
      setSave("saved");
      void loadChapter();
    } finally { setWritingEnglish(false); }
  }

  /** One step on another language that the server stores as a new revision. Our own edits are saved first. */
  async function languageStep(code: string, method: "POST" | "DELETE", path = "") {
    if (!draftRef.current || translating) return;
    setTranslating(code);
    try {
      await flush();
      if (dirty.current) throw new Error(t("unsaved"));
      const r = await api<Draft>(`${base}/draft/translations/${code}${path}`, { method, headers: { "If-Match": `"${revRef.current}"`, "X-Lock-Holder": holder.current } });
      draftRef.current = r.data;
      revRef.current = r.data.revision;
      setDraft(r.data);
      setSave("saved");
      void loadChapter();
    } finally { setTranslating(null); }
  }
  const makeLanguage = (code: string) => languageStep(code, "POST");
  const approveLanguage = (code: string) => languageStep(code, "POST", "/approve");
  const removeLanguage = async (code: string) => { await languageStep(code, "DELETE"); setLanguage("class"); };

  /** One step on the audio lesson that the server stores as a new revision. */
  async function lessonStep(path: string, json?: unknown) {
    const r = await api<Draft>(`${base}/draft/lesson${path}`, { method: "POST", ...(json ? { json } : {}), headers: { "If-Match": `"${revRef.current}"`, "X-Lock-Holder": holder.current } });
    draftRef.current = r.data;
    revRef.current = r.data.revision;
    setDraft(r.data);
    setSave("saved");
    return r.data;
  }

  /** Write parts of the audio lesson, one request for each, so every finished part is kept. No ids: plan the lesson first. */
  async function writeLesson(topicIds?: string[]) {
    if (readOnly) return;
    setLessonAt({ topic: 0, total: topicIds?.length ?? 1, title: "" });
    try {
      await flush();
      if (dirty.current) throw new Error(t("unsaved"));
      const planned = topicIds ? draftRef.current : await lessonStep("", { step: "plan" });
      const topics = planned?.lesson?.topics.filter((x) => !topicIds || topicIds.includes(x.id)) ?? [];
      for (const [i, x] of topics.entries()) {
        setLessonAt({ topic: i + 1, total: topics.length, title: x.title });
        await lessonStep("", { step: "write", topicId: x.id });
      }
    } finally {
      setLessonAt(null);
      void loadChapter();
    }
  }

  async function approveLesson() {
    if (readOnly) return;
    setApprovingLesson(true);
    try {
      await flush();
      if (dirty.current) throw new Error(t("unsaved"));
      await lessonStep("/approve");
      void loadChapter();
    } finally { setApprovingLesson(false); }
  }

  // ---------------------------------------------------------------- workflow actions
  async function run(fn: () => Promise<unknown>) {
    setBusy(true);
    setError(null);
    try { await fn(); } catch (e) { setError(e); } finally { setBusy(false); }
  }
  const generate = (confirmRegenerate: boolean, languages: string[] = []) => post(`${base}/draft/generate`, { ...(confirmRegenerate ? { confirmRegenerate: true } : {}), ...(languages.length ? { languages } : {}) }).then(async () => { draftRef.current = null; setDraft(null); revRef.current = 0; await loadChapter(); });
  const approve = () => run(async () => {
    await flush();
    await post(`${base}/approve`, {});
    await loadChapter(); await loadDraft(); setEditing(false);
    goStep("build");
  });
  const stopAutosave = async () => {
    clearTimeout(timer.current);
    while (saving.current) await new Promise((r) => setTimeout(r, 100));
    dirty.current = 0;
  };
  const restarted = async () => {
    draftRef.current = null;
    revRef.current = 0;
    setDraft(null);
    setSave("saved");
    setEditing(false);
    setLock({ mine: false });
    setQuery({ step: null, tab: null, lang: null, panel: null, sentence: null, paragraph: null });
    await loadChapter();
  };
  const build = () => run(async () => { await post(`${base}/build`); await loadChapter(); goStep("build"); });
  const publish = (body: PublishBody) => run(async () => { setPublished(await post<PublishResult>(`${base}/publish`, body)); setJust(true); await loadChapter(); goStep(""); });

  // ---------------------------------------------------------------- review keys (plan 5.2): J/K next and previous item, V verified, E edit, F flag
  const keysRef = useRef<(e: KeyboardEvent) => void>(() => undefined);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => keysRef.current(e);
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, []);

  // ---------------------------------------------------------------- render
  if (!chapter) return error ? <PageProblem error={error} backHref={`/classes/${classCode}`} backLabel={t("openClass")} /> : <div className="page"><Loading /></div>;
  if (chapter.linkedFrom) {
    return (
      <div className="page chapter-page">
        <Breadcrumb items={[...classCrumbs(cls, classCode), { label: chapter.title }]} />
        <header className="ch-head"><div><h1>{chapter.title}</h1>{cls && <p>{cls.name}</p>}</div></header>
        <CopyNotice chapter={chapter} />
      </div>
    );
  }

  const rows = draft ? flagRows(draft) : [];
  const blockers = openBlockers(rows);
  const lang = cls?.language ?? draft?.content.targetLanguage ?? "hi";
  const saveText = save === "saved" ? t("saved") : save === "saving" ? t("saving") : save === "unsaved" ? t("unsaved") : save === "conflict" ? t("conflictMsg") : save === "blocked" ? "Not saved yet: fix the mind map items first." : t("saveFailed", { msg: save.error });

  const queue = draft ? triageQueue(draft) : [];
  const currentSentence = target && draft?.content.paragraphs.some((p) => p.sentences.some((x) => x.id === target)) ? target : undefined;
  keysRef.current = (e: KeyboardEvent) => {
    if (view !== "review" || section !== "text" || language !== "class" || !draft || e.altKey || e.ctrlKey || e.metaKey || e.repeat) return;
    const el = e.target as HTMLElement | null;
    if (el && (el.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(el.tagName))) return;
    const k = e.key.toLowerCase();
    if (k === "j" || k === "k") {
      const next = stepQueue(queue, target, k === "j" ? 1 : -1);
      if (next) { e.preventDefault(); jump(next.paragraphId, next.sentenceId, true); }
    } else if (currentSentence && k === "e") {
      e.preventDefault();
      document.getElementById(`s-${currentSentence}`)?.focus();
    } else if (currentSentence && !readOnly && (k === "v" || k === "f")) {
      e.preventDefault();
      update((d) => (k === "v" ? verifySentence(d, currentSentence) : flagSentence(d, currentSentence)));
    }
  };

  function jump(pid: string, sid?: string, focus = false) {
    // Opening a sentence is a place the teacher can come back to: push it so Back returns to the list.
    setQuery({ step: "review", tab: "text", lang: null, panel: null, sentence: sid ?? null, paragraph: sid ? null : pid }, { push: true });
    setTarget(sid ?? pid);
    setTimeout(() => {
      const el = document.getElementById(sid ? `sent-${sid}` : `para-${pid}`);
      el?.scrollIntoView({ block: "center" });
      if (focus && el) { if (el.tabIndex < 0 && !sid) el.tabIndex = -1; el.focus({ preventScroll: true }); }
    }, 50);
  }

  function resolve(id: string, resolved: boolean) {
    update((d) => {
      const f = d.flags.find((x) => x.id === id);
      if (f) f.resolved = resolved;
      else if (id.startsWith("sentence-")) for (const p of d.content.paragraphs) for (const s of p.sentences) if (`sentence-${s.id}` === id && s.status === "flagged") s.status = "draft";
    });
  }

  // A chapter made from pasted text, or before pages were kept, has no Book pages section.
  const paged = !!draft?.content.pages;
  // A chapter whose class language is English has nothing to add.
  const bilingual = !!draft && draft.content.targetLanguage !== "en";

  const st = chapter.status;
  const after = (states: ChapterProject["status"][]) => states.includes(st);
  const mapProblems = draft ? outlineProblems(draft.mindmap.nodes).length : 0;
  const approved = after(["approved", "building", "built", "published"]) || (st === "failed" && chapter.job?.kind === "build");
  const own = draft?.content.targetLanguage ?? lang;
  const subject = cls?.subject ?? "";
  const cover = coverFrom(chapter.cover);
  const shownCover = cover ?? subjectCover(subject);
  const number = chapter.textbook?.number;
  const file = [...sources].reverse().find((x) => x.filename && x.kind && x.kind !== "txt");
  const version = published?.version ?? chapter.publishedVersion ?? 0;

  const pill = st === "created" ? t("flPillNew") : st === "sources_added" ? t("flPillFile") : st === "drafting" ? t("statusDrafting")
    : st === "failed" ? t("failedTitle") : st === "building" ? t("flBuilding") : st === "published" ? t("flPillLive", { v: version })
    : st === "built" ? t("flPillBuilt") : st === "approved" ? t("flPillApproved")
    : chapter.publishedVersion ? t("flPillEditing", { next: chapter.publishedVersion + 1, v: chapter.publishedVersion }) : t("flPillReview");

  const locked = isReviewer ? t("reviewerReadOnly") : lock.mine ? "" : lock.yours ? t("lockYours") : lock.expiresAt ? (lock.holderName ? t("lockHolder", { name: lock.holderName, time: fmtTime(lock.expiresAt) }) : t("lockOther", { time: fmtTime(lock.expiresAt) })) : canEdit ? t("lockNone") : "";
  const statusLine = (
    <>
      <span className={save === "saved" ? "chip ok ch-saved" : "chip warn ch-saved"}>{save === "saved" ? "✓" : "…"} {saveText}</span>
      {save === "conflict" && <button type="button" className="small" onClick={() => { dirty.current = 0; void loadDraft(); setSave("saved"); }}>{t("reload")}</button>}
      {!canEdit && <span className="chip ok">{t("readOnlyState", { status: statusLabel(chapter.status) })}</span>}
      {canEdit && lock.mine && <span className="muted">{t("lockMine")}</span>}
      {locked && <span className="muted">{locked}</span>}
      {!isReviewer && !lock.mine && lock.yours && <button type="button" className="small" onClick={() => { void acquire(true).then(() => loadDraft()); }}>{t("lockUseHere")}</button>}
    </>
  );

  const failedNote = st === "failed" && chapter.error && <div className="alert fl-alert" role="alert"><strong>{t("failedTitle")}:</strong> {chapter.error.title}. {chapter.error.detail}</div>;
  const toReview = () => goStep("review");

  /** The detailed editor of a section, behind "More tools". */
  function tools(d: Draft, which: ReviewSection) {
    const common = { draft: d, update, readOnly };
    switch (which) {
      case "preview": return <Preview draft={language === "en" ? (withEnglish(d).available ? withEnglish(d).view : d) : language !== "class" ? inLanguage(d, language) : d} />;
      case "text": return (
        <>
          {wide ? (
            <ReviewTable {...common} level={level} onLevel={setLevel} compare={compare} onCompare={setCompare} changedOnly={changedOnly} onChangedOnly={setChangedOnly}
              lensOn={lensOn} onLens={setLensOn} baselines={baselines} target={target} language={lang} notes={rows} onResolve={resolve}
              canEdit={canEdit} canStartEdit={!isReviewer} onStartEdit={(sid) => { setEditing(true); setTarget(sid); setTimeout(() => document.getElementById(`s-${sid}`)?.focus(), 150); }} />
          ) : (
            <>
              <div className="row" role="group" aria-label={t("panelReview")}>
                <button type="button" className={level === "standard" ? "chip sel" : "chip"} aria-pressed={level === "standard"} style={{ minHeight: 32 }} onClick={() => setLevel("standard")}>{t("levelStandard")}</button>
                <button type="button" className={level === "simple" ? "chip sel" : "chip"} aria-pressed={level === "simple"} style={{ minHeight: 32 }} onClick={() => setLevel("simple")}>{t("levelSimple")}</button>
              </div>
              <div className="row review-tools">
                <label style={{ fontWeight: 400 }}>{t("compareWith")}{" "}
                  <select value={compare} onChange={(e) => setCompare(e.target.value as ReviewView["compare"])} style={{ width: "auto" }}>
                    <option value="ai">{t("compareAi")}</option>
                    {baselines?.published && <option value="published">{t("comparePublished")}</option>}
                    <option value="off">{t("compareOff")}</option>
                  </select>
                </label>
                <label style={{ fontWeight: 400 }}><input type="checkbox" checked={changedOnly} disabled={compare === "off"} onChange={(e) => setChangedOnly(e.target.checked)} /> {t("changedOnly")}</label>
                <button type="button" aria-pressed={lensOn} onClick={() => setLensOn(!lensOn)}>{t("confidenceLens")}</button>
              </div>
              <p className="hint keys-hint">{t("reviewKeys")}</p>
              {canEdit && <DictateNote />}
              <TextEditor {...common} level={level} target={target} compact={!canEdit}
                review={{ baseline: compare === "off" ? undefined : baselines?.[compare], compare, lens: lensOn, changedOnly: changedOnly && compare !== "off" }} />
            </>
          )}
          <details className="rv-audio">
            <summary>{t("tileAudio")}</summary>
            <AudioScript draft={d} />
          </details>
        </>
      );
      case "pages": return paged && <PagesEditor {...common} busyPage={remaking} onRewrite={rewritePage} onResolve={resolve} />;
      case "glossary": return <GlossaryEditor {...common} />;
      case "mindmap": return <MindmapEditor {...common} basePath={base} />;
      case "summary": return <><SummaryEditor {...common} /><TablesEditor {...common} /></>;
      case "quiz": return <QuizEditor {...common} />;
      case "flashcards": return <FlashcardEditor {...common} />;
      case "qa": return <QaEditor {...common} />;
      case "lesson": return <LessonEditor {...common} basePath={base} progress={lessonAt} onMake={() => writeLesson()} onWrite={writeLesson} onApprove={approveLesson} />;
      default: return null;
    }
  }

  /** The pages that read or change the draft need it, and its page pictures and figures. */
  const withDraft = (node: (d: Draft) => ReactNode) => !draft ? <div className="fl-flow"><Loading /></div> : (
    <FigureBase.Provider value={`${base}/figures/${draft.draftId}`}>
      <BookProvider base={pageBase(base, draft)} pages={draft.content.pages}>
        <JumpContext.Provider value={(pid, sid) => jump(pid, sid)}>{node(draft)}</JumpContext.Provider>
      </BookProvider>
    </FigureBase.Provider>
  );

  let page: ReactNode;
  if (view === "draft") {
    page = (
      <div className="fl-night">
        <PipelineView basePath={base} job={chapter.job} running={chapter.status === "drafting"} source={sources.find((s) => s.latest)}
          language={lang} onOpen={() => { setWatching(false); goStep(""); }} />
      </div>
    );
  } else if (view === "sources") {
    page = (
      <>
        {failedNote}
        <SourcesStep basePath={base} count={chapter.sourceIds.length} language={lang}
          canAdd={!isReviewer && ["created", "sources_added", "failed"].includes(chapter.status)}
          canGenerate={!isReviewer && ["sources_added", "failed"].includes(chapter.status)} regenerate={reviewable && !isReviewer}
          restarted={chapter.status === "sources_added" && chapter.draftRevision > 0} sources={sources} onView={openViewer}
          onChanged={() => void loadChapter()} onGenerate={async (confirm, languages) => { await generate(confirm, languages); goStep(""); }}
          cover={cover} subject={subject} title={chapter.title} number={number}
          back={hasDraftText(chapter) ? <BackButton onClick={toReview}>{t("flBackReview")}</BackButton> : <Link className="btn fl-quiet" href={`/classes/${classCode}`}><Icon name="arrow" size={16} className="fl-flip" />{t("flBackToClass")}</Link>}
          next={hasDraftText(chapter) ? <button type="button" className="primary fl-big" onClick={toReview}>{t("flSeeDraft")} <Icon name="arrow" size={18} /></button> : undefined} />
      </>
    );
  } else if (view === "review") {
    page = (
      <>
        {withDraft((d) => (
          <ReviewStep draft={d} label={t("panelReview")}
            code={language === "class" ? d.content.targetLanguage : language}
            onCode={(code) => { setQuery({ lang: code === d.content.targetLanguage ? null : code, tab: tab === "english" ? "text" : tab === "overview" ? null : tab }); }}
            section={section} onSection={(next) => setTab(next)}
            readOnly={readOnly} canManage={canEdit && lock.mine} approved={approved} status={statusLine} update={update} onResolve={resolve}
            level={level} onLevel={setLevel} target={target} onTarget={setTarget}
            basePath={base} busyPage={remaking} onRewrite={rewritePage}
            translating={translating} writingEnglish={writingEnglish} onMake={makeLanguage} onApproveLanguage={approveLanguage} onRemoveLanguage={removeLanguage}
            onWriteEnglish={writeEnglish} onApproveLesson={approveLesson}
            phone={view === "review" && wide && phoneOn && hasDraft} cover={shownCover} title={chapter.title}
            className={[cls?.name, cls?.subject].filter((x, i, all) => x && (i === 0 || !all[0]?.toLowerCase().includes(x.toLowerCase()))).join(" · ")}
            tools={(which) => tools(d, which)} />
        ))}
        <ActionBar
          back={queue.length > 0 && <button type="button" className="fl-soft" onClick={() => { const next = stepQueue(queue, target, 1); if (next) jump(next.paragraphId, next.sentenceId, true); }}><Icon name="arrow" size={16} />{t("flNextNote")}</button>}
          next={reviewable && !isReviewer ? <button type="button" className={`primary fl-big${blockers ? "" : " fl-shine"}`} onClick={() => goStep("approve")}>{t("flNextApprove")} <Icon name="arrow" size={18} /></button>
            : !canEdit && !isReviewer ? <button type="button" className="primary fl-big" onClick={() => setEditing(true)}><Icon name="pen" size={18} />{t("editAgain")}</button> : undefined}>
          {reviewable ? (blockers > 0 ? (blockers === 1 ? t("flFixOne") : t("flFixN", { n: blockers })) : t("flAllFixed")) : null}
        </ActionBar>
      </>
    );
  } else if (view === "approve") {
    page = withDraft((d) => {
      const sample = d.content.paragraphs.find((p) => p.kind === "text")?.sentences[0] ?? d.content.paragraphs[0]?.sentences[0];
      const read = (code: string) => () => setQuery({ step: "review", lang: code === "class" ? null : code, tab: "text", sentence: null, paragraph: null }, { push: true });
      const cards: LanguageCard[] = [
        { code: own, name: ownName(own), note: t("lgClass"), sample: sample?.standard ?? "", approved, onRead: read("class") },
        ...(bilingual ? [{ code: "en", name: "English", note: t("flAlwaysWritten"), sample: sample?.source ?? "", approved: englishState(d).checked, blocked: englishState(d).checked ? undefined : t("flNotChecked"), onRead: read("en") }] : []),
        ...CHAPTER_LANGUAGES.filter((c) => c !== own && d.translations?.[c]).map((c) => {
          const state = translationState(d, c);
          const toMake = state.missing.size + state.stale.size;
          return {
            code: c, name: ownName(c), note: languageName(c), sample: inLanguage(d, c).content.paragraphs.flatMap((p) => p.sentences).find((s) => s.id === sample?.id)?.standard ?? "",
            approved: state.checked, blocked: toMake ? t("lgToMake", { n: toMake }) : undefined, onRead: read(c),
            onApprove: !isReviewer && canEdit && lock.mine ? () => void run(() => approveLanguage(c)) : undefined,
          };
        }),
      ];
      const ticks: [string, boolean][] = [
        [t("checkSource"), chapter.sourceIds.length > 0], [t("checkDraft"), true], [t("checkFlags"), blockers === 0], [t("checkMap"), mapProblems === 0],
        ...(d.lesson ? [[t("statusLessonApproved"), lessonApproved(d)] as [string, boolean]] : []),
      ];
      return (
        <ApproveStep cover={shownCover} open={blockers} queue={queue} ticks={ticks} languages={cards}
          approvedBy={approved ? d.review.approvedBy ?? "" : undefined} name={me?.name ?? ""} canApprove={!isReviewer && !readOnly && reviewable} busy={busy || translating !== null}
          onFix={(pid, sid) => jump(pid, sid, true)} onApprove={() => void approve()} onNext={() => goStep("build")}
          back={<BackButton onClick={toReview}>{t("flBackReview")}</BackButton>} />
      );
    });
  } else if (view === "build") {
    const notes = !draft ? [] : [
      ...(bilingual ? [t(englishState(draft).checked ? "enIncluded" : "enNotIncluded")] : []),
      t(!draft.lesson ? "lsNoneInBuild" : lessonApproved(draft) ? "lsIncluded" : "lsNotIncluded"),
      ...languageNotes(draft),
    ];
    page = (
      <>
        {failedNote}
        <BuildStep cover={shownCover} built={after(["built", "published"])} building={st === "building"} failed={st === "failed"} job={chapter.job}
          approvedBy={draft?.review.approvedBy} notes={notes} canBuild={!isReviewer && (st === "approved" || st === "failed")} busy={busy}
          onBuild={() => void build()} onPreview={() => goStep("preview")}
          back={<BackButton onClick={() => goStep("approve")}>{t("flBackApprove")}</BackButton>} />
      </>
    );
  } else if (view === "preview") {
    page = withDraft((d) => (
      <PreviewStep draft={d} cover={shownCover} chapterTitle={chapter.title}
        languages={[own, ...CHAPTER_LANGUAGES.filter((c) => c !== own && d.translations?.[c] && translationState(d, c).checked)]}
        onNext={st === "built" && !isReviewer ? () => goStep("publish") : undefined}
        back={<BackButton onClick={toReview}>{t("flWrong")}</BackButton>} />
    ));
  } else if (view === "publish") {
    page = isReviewer ? <div className="fl-flow"><p className="notice">{t("reviewerReadOnly")}</p></div> : (
      <PublishStep base={base} className={cls?.name ?? classCode} first={!chapter.publishedVersion} busy={busy} cover={shownCover} onPublish={(body) => void publish(body)}
        back={<BackButton onClick={() => goStep("preview")}>{t("flBackPreview")}</BackButton>}
        aside={
          <aside className="fl-arrives">
            <div className="top">
              <Art name={shownCover.art} className="fl-float" />
              <small>{[subject, number ? t("flChapterN", { n: number }) : ""].filter(Boolean).join(" · ")}</small>
              <h2>{chapter.title}</h2>
              {draft && <p>{[own, ...CHAPTER_LANGUAGES.filter((c) => c !== own && draft.translations?.[c] && translationState(draft, c).checked)].filter((c) => c !== "en").map((c) => <span key={c} lang={c}>{c === own ? draft.content.title.target : inLanguage(draft, c).content.title.target}</span>)}</p>}
            </div>
            {draft && (
              <ul>
                {([["classes", "tileText", draft.content.paragraphs.length], ["nodes", "tileMindmap", draft.mindmap.nodes.length], ["bolt", "tileFlashcards", draft.study.flashcards.length],
                  ["help", "tileQuiz", draft.study.quiz.length], ["glossary", "tileGlossary", draft.glossary.terms.length], ["chat", "tileQa", draft.qa.items.length]] as [IconName, Key, number][])
                  .map(([icon, key, n]) => <li key={key}><Icon name={icon} size={16} />{t(key)}<b>{n}</b></li>)}
              </ul>
            )}
          </aside>
        } />
    );
  } else {
    page = (
      <LiveStep cover={shownCover} title={chapter.title} version={version} className={cls?.name ?? classCode} delivery={chapter.delivery} published={published} just={just}
        seeHref={`/classes/${classCode}/chapters/${chapterId}/published`} classHref={`/classes/${classCode}`}
        onEditAgain={isReviewer ? undefined : () => { setEditing(true); goStep("review"); }}
        more={isReviewer ? undefined : <PublishStep key={published?.also.length ?? 0} base={base} className={cls?.name ?? classCode} again busy={busy} cover={shownCover} onPublish={(body) => void publish(body)} />}
        back={<BackButton onClick={toReview}>{t("flSeeText")}</BackButton>} />
    );
  }

  return (
    <div className={`fl fl-on-${view} chapter-page`}>
      <SourceViewer basePath={base} source={viewing} open={viewOpen} onClose={() => setViewOpen(false)} />
      <FlowHero cover={cover} fallback={subjectCover(subject)} crumbs={<Breadcrumb items={[...classCrumbs(cls, classCode), { label: chapter.title }]} />}
        title={chapter.title} pill={pill} ok={st === "published"}
        sub={cls ? (cls.name.toLowerCase().includes(cls.subject.toLowerCase()) ? cls.name : `${cls.name} • ${cls.subject}`) : undefined}
        actions={
          <>
            {file && <button type="button" className="fl-glass-btn" onClick={() => openViewer(file)}><Icon name="pdf" size={16} /><span>{file.filename}</span></button>}
            {!isReviewer && canRestart(chapter) && <RestartChapter classCode={classCode} chapter={chapter} className="fl-glass-btn" before={stopAutosave} onRestarted={restarted} />}
            {view === "review" && wide && hasDraft && <button type="button" className="fl-glass-btn" aria-pressed={phoneOn} onClick={() => setPhoneOn(!phoneOn)}><Icon name="eye" size={16} />{t(phoneOn ? "flHidePhone" : "flShowPhone")}</button>}
          </>
        }>
        <Journey view={view} done={stepsDone(chapter)} busy={st === "drafting" || st === "building"} canOpen={(v) => !processing && canView(v, chapter)} onOpen={(v) => goStep(v)} />
      </FlowHero>
      {error !== null && <div className="fl-alert"><ErrorAlert error={error} /></div>}
      <div className="fl-page">{page}</div>
    </div>
  );
}
