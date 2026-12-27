"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { Breadcrumb } from "@/components/ui";
import { classCrumbs } from "@/lib/web/groups";
import { t, type Key } from "@/i18n";
import { PageProblem } from "@/components/Blank";
import { CopyNotice } from "@/components/CopyNotice";
import { ErrorAlert, Field, Loading, StatusChip, statusLabel, fmtTime, DictateNote } from "@/components/common";
import { type ReviewView, AudioScript, FlashcardEditor, GlossaryEditor, MindmapEditor, QaEditor, QuizEditor, SummaryEditor, TablesEditor, TextEditor } from "@/components/editors";
import { FigureBase } from "@/components/FigureImage";
import { JumpContext } from "@/components/ParagraphPicker";
import { Preview } from "@/components/Preview";
import { BookProvider, pageBase } from "@/components/PageViewer";
import { PagesEditor } from "@/components/tabs/Pages";
import { EnglishEditor } from "@/components/tabs/English";
import { LanguageBar, LanguageEditor } from "@/components/tabs/Languages";
import { LessonEditor, type LessonProgress } from "@/components/tabs/Lesson";
import { applyEnglishRules, englishState } from "@/lib/english";
import { applyTranslationRules, CHAPTER_LANGUAGES, ownName, translationState } from "@/lib/translations";
import { applyLessonRules, lessonApproved } from "@/lib/lesson";
import { canRestart, RestartChapter } from "@/components/RestartChapter";
import { JobProgress, SourcesStep } from "@/components/Steps";
import { PipelineView } from "@/components/PipelineView";
import { SourceList } from "@/components/SourceList";
import { SourceViewer } from "@/components/SourceViewer";
import { ReviewTable } from "@/components/ReviewTable";
import { type CheckItem, ChapterSteps, Outline, OutputState, PublishChecklist } from "@/components/ChapterParts";
import { Delivery, PublishStep, type PublishBody } from "@/components/PublishStep";
import type { PublishResult } from "@/lib/service/publish";
import { Icon, type IconName } from "@/components/icons";
import { api, ApiProblem, chapterPath, get, messageOf, post } from "@/lib/web/api";
import { filterFlags, flagCountByParagraph, flagRows, openBlockers, type FlagFilter } from "@/lib/web/flags";
import { flagSentence, stepQueue, triageQueue, verifySentence } from "@/lib/web/review";
import { outlineProblems } from "@/lib/web/outline";
import { tabHolder } from "@/lib/web/session";
import { setQuery, useUrlParam } from "@/lib/web/urlState";
import { gridColumns, Splitter, usePaneLayout } from "@/components/Panes";
import { useSizeClass } from "@/lib/web/sizeClass";
import { classRoleOf, useMe } from "@/lib/web/me";
import type { Baselines, ChapterProject, ClassView, Draft, PageMode, SourceView } from "@/lib/types";
import { shortId } from "@/lib/web/labels";

const TABS = ["pages", "text", "glossary", "mindmap", "summary", "quiz", "flashcards", "qa", "tables", "english", "audio", "lesson", "preview"] as const;
type Tab = (typeof TABS)[number];
const PANELS = ["sources", "review", "outputs"] as const;
type Panel = (typeof PANELS)[number];
type SaveState = "saved" | "saving" | "unsaved" | "blocked" | "conflict" | { error: string };
type LockState = { mine: boolean; expiresAt?: string; holderName?: string };
const lockedBy = (e: ApiProblem): LockState => ({ mine: false, expiresAt: e.problem.expiresAt as string | undefined, holderName: e.problem.holderName as string | undefined });

const TILES: [Tab, Key][] = [
  ["pages", "tabPages"], ["text", "tileText"], ["glossary", "tileGlossary"], ["mindmap", "tileMindmap"], ["summary", "tileSummary"], ["quiz", "tileQuiz"],
  ["flashcards", "tileFlashcards"], ["qa", "tileQa"], ["tables", "tileTables"], ["english", "tileEnglish"], ["audio", "tileAudio"], ["lesson", "tileLesson"],
];
const TAB_LABEL: Record<Tab, Key> = {
  pages: "tabPages", text: "tabText", glossary: "tileGlossary", mindmap: "tileMindmap", summary: "tileSummary", quiz: "tileQuiz",
  flashcards: "tileFlashcards", qa: "tabQa", tables: "tileTables", english: "tileEnglish", audio: "tileAudio", lesson: "tileLesson", preview: "tabPreview",
};

const TAB_ICON: Record<Tab, IconName> = {
  pages: "file", text: "classes", glossary: "glossary", mindmap: "nodes", summary: "file", quiz: "help",
  flashcards: "bolt", qa: "chat", tables: "grid", english: "translate", audio: "headphones", lesson: "chat", preview: "eye",
};

const STEP_ORDER = ["stepSources", "stepDraft", "stepReview", "stepApprove", "stepBuild", "stepPreview", "stepPublish"] as const;

function currentStep(status: ChapterProject["status"]): number {
  switch (status) {
    case "created": case "sources_added": case "failed": return 0;
    case "drafting": return 1;
    case "draft_ready": case "in_review": return 2;
    case "approved": return 4;
    case "building": return 4;
    case "built": return 6;
    default: return 7; // published: every step is done
  }
}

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
  const [panel, setPanel] = useUrlParam<Panel>("panel", PANELS, "review");
  const [tab, setTab] = useUrlParam<Tab>("tab", TABS, "text");
  // "class" shows the chapter as it is written; another code shows that language beside the English.
  const [asked_, setLanguage] = useUrlParam<string>("lang", ["class", ...CHAPTER_LANGUAGES], "class");
  const [translating, setTranslating] = useState<string | null>(null);
  const size = useSizeClass();
  const wide = size !== "compact" && size !== "medium";
  const panes = usePaneLayout();
  const wsRef = useRef<HTMLDivElement>(null);
  const [level, setLevel] = useState<"standard" | "simple">("standard");
  const [baselines, setBaselines] = useState<Baselines | null>(null);
  const [compare, setCompare] = useState<ReviewView["compare"]>("ai");
  const [lensOn, setLensOn] = useState(false);
  const [changedOnly, setChangedOnly] = useState(false);
  const [filter, setFilter] = useState<FlagFilter>("open");
  const [target, setTarget] = useState<string | undefined>();
  const [save, setSave] = useState<SaveState>("saved");
  const [lock, setLock] = useState<LockState>({ mine: false });
  const [editing, setEditing] = useState(false);
  const [showSources, setShowSources] = useState(false);
  const [edited, setEdited] = useState<Set<Tab>>(new Set());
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
  const tabRef = useRef<Tab>("text");
  tabRef.current = tab;

  const status = chapter?.status;
  if (status === "drafting" && !watching) setWatching(true);
  if (watching && status && !["drafting", "draft_ready", "in_review"].includes(status)) setWatching(false);
  const processing = status === "drafting" || (watching && (status === "draft_ready" || status === "in_review"));
  const reviewable = status === "draft_ready" || status === "in_review";
  const canEdit = (reviewable || editing) && !isReviewer;
  const readOnly = !canEdit || !lock.mine || remaking !== null || writingEnglish || lessonAt !== null || approvingLesson || translating !== null;
  const language = draft?.translations?.[asked_] && asked_ !== draft.content.targetLanguage ? asked_ : "class";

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
    if (s && draft) { setTarget(s); setTab("text"); setTimeout(() => document.getElementById(`sent-${s}`)?.scrollIntoView({ block: "center" }), 50); }
  }, [draft === null]); // eslint-disable-line react-hooks/exhaustive-deps

  // ---------------------------------------------------------------- lock lease
  const acquire = useCallback(async () => {
    try {
      const l = await post<{ expiresAt: string }>(`${base}/lock`, { holder: holder.current });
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
    setEdited((s) => new Set(s).add(tabRef.current));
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
      setEdited((s) => new Set(s).add("pages"));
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
      setEdited((s) => new Set(s).add("english"));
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
    setEdited((s) => new Set(s).add("lesson"));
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
  const generate = (confirmRegenerate: boolean, languages: string[] = []) => post(`${base}/draft/generate`, { ...(confirmRegenerate ? { confirmRegenerate: true } : {}), ...(languages.length ? { languages } : {}) }).then(async () => { draftRef.current = null; setDraft(null); revRef.current = 0; setShowSources(false); await loadChapter(); });
  const approve = () => run(async () => {
    await flush();
    await post(`${base}/approve`, {});
    await loadChapter(); await loadDraft(); setEditing(false);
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
    setShowSources(false);
    setEdited(new Set());
    setLock({ mine: false });
    setQuery({ tab: null, panel: null, sentence: null, paragraph: null });
    await loadChapter();
  };
  const build = () => run(async () => { await post(`${base}/build`); await loadChapter(); });
  const publish = (body: PublishBody) => run(async () => { setPublished(await post<PublishResult>(`${base}/publish`, body)); await loadChapter(); });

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
  const counts = flagCountByParagraph(rows);
  const step = processing ? 1 : currentStep(chapter.status);
  const lang = cls?.language ?? draft?.content.targetLanguage ?? "hi";
  const saveText = save === "saved" ? t("saved") : save === "saving" ? t("saving") : save === "unsaved" ? t("unsaved") : save === "conflict" ? t("conflictMsg") : save === "blocked" ? "Not saved yet: fix the mind map items first." : t("saveFailed", { msg: save.error });

  const queue = draft ? triageQueue(draft) : [];
  const currentSentence = target && draft?.content.paragraphs.some((p) => p.sentences.some((x) => x.id === target)) ? target : undefined;
  keysRef.current = (e: KeyboardEvent) => {
    if (tab !== "text" || !draft || processing || e.altKey || e.ctrlKey || e.metaKey || e.repeat) return;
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
    setQuery({ tab: null, panel: null, sentence: sid ?? null, paragraph: sid ? null : pid }, { push: true });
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

  const tileState = (tile: Tab): { text: string; cls: string } => {
    if (tile === "audio") return { text: t("statusBuiltLater"), cls: "" };
    if (tile === "lesson") return !draft?.lesson ? { text: t("statusOptional"), cls: "" } : lessonApproved(draft) ? { text: t("statusLessonApproved"), cls: "ok" } : { text: t("statusNeedsReview"), cls: "warn" };
    if (tile === "english") return draft && englishState(draft).checked ? { text: t("statusChecked"), cls: "ok" } : { text: t("statusNeedsReview"), cls: "warn" };
    if (edited.has(tile)) return { text: t("statusEdited"), cls: "sel" };
    const needs = tile === "pages" ? !!draft?.flags.some((f) => f.kind === "page_check" && !f.resolved) : tile === "text" ? blockers > 0 : tile === "glossary" ? !!draft?.glossary.terms.some((x) => x.status === "proposed") : tile === "mindmap" ? !!draft && outlineProblems(draft.mindmap.nodes).length > 0 : false;
    return needs ? { text: t("statusNeedsReview"), cls: "warn" } : { text: t("statusGenerated"), cls: "ok" };
  };

  // A chapter made from pasted text, or before pages were kept, has no Pages tab.
  const paged = !!draft?.content.pages;
  // A chapter whose class language is English has nothing to add.
  const bilingual = !!draft && draft.content.targetLanguage !== "en";
  const offered = (id: Tab) => (id === "pages" ? paged : id === "english" ? bilingual : true);
  const tabs = TABS.filter(offered);
  // While the sources are folded to their pill, the editor is wide enough to lay the text out as a table.
  const folded = wide && panes.layout.collapsed[0];

  // centre content
  let centre: React.ReactNode;
  const sourceStep = step === 0 || showSources;
  if (processing) {
    centre = (
      <PipelineView basePath={base} job={chapter.job} running={chapter.status === "drafting"} source={sources.find((s) => s.latest)}
        language={lang} onOpen={() => setWatching(false)} />
    );
  } else if (sourceStep) {
    centre = (
      <SourcesStep basePath={base} count={chapter.sourceIds.length} language={lang}
        canAdd={["created", "sources_added", "failed"].includes(chapter.status)}
        canGenerate={["sources_added", "failed"].includes(chapter.status)} regenerate={showSources && (reviewable)}
        restarted={chapter.status === "sources_added" && chapter.draftRevision > 0} sources={sources} onView={openViewer}
        onChanged={() => void loadChapter()} onGenerate={generate} />
    );
  } else if (!draft) {
    centre = <Loading />;
  } else {
    const common = { draft, update, readOnly };
    const own = draft.content.targetLanguage;
    const languageProps = { ...common, readOnly: !canEdit || !lock.mine, busy: translating, basePath: base, onMake: makeLanguage, onApprove: approveLanguage };
    centre = (
      <FigureBase.Provider value={`${base}/figures/${draft.draftId}`}>
      <BookProvider base={pageBase(base, draft)} pages={draft.content.pages}>
      <JumpContext.Provider value={(pid, sid) => jump(pid, sid)}>
        {language !== "class" ? <LanguageEditor key={language} {...languageProps} code={language} onRemove={removeLanguage} /> : <>
        {tab === "pages" && paged && <PagesEditor {...common} busyPage={remaking} onRewrite={rewritePage} onResolve={resolve} />}
        {tab === "text" && folded && (
          <ReviewTable {...common} level={level} onLevel={setLevel} compare={compare} onCompare={setCompare} changedOnly={changedOnly} onChangedOnly={setChangedOnly}
            lensOn={lensOn} onLens={setLensOn} baselines={baselines} target={target} language={lang} notes={rows} onResolve={resolve}
            canEdit={canEdit} canStartEdit={!isReviewer} onStartEdit={(sid) => { setEditing(true); setTarget(sid); setTimeout(() => document.getElementById(`s-${sid}`)?.focus(), 150); }} />
        )}
        {tab === "text" && !folded && (
          <>
            <div className="row" role="group" aria-label={t("panelReview")}>
              <button className={level === "standard" ? "chip sel" : "chip"} aria-pressed={level === "standard"} style={{ minHeight: 32 }} onClick={() => setLevel("standard")}>{t("levelStandard")}</button>
              <button className={level === "simple" ? "chip sel" : "chip"} aria-pressed={level === "simple"} style={{ minHeight: 32 }} onClick={() => setLevel("simple")}>{t("levelSimple")}</button>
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
              <button aria-pressed={lensOn} onClick={() => setLensOn(!lensOn)}>{t("confidenceLens")}</button>
            </div>
            <p className="hint keys-hint">{t("reviewKeys")}</p>
            {canEdit && <DictateNote />}
            <TextEditor {...common} level={level} target={target} compact={!canEdit}
              review={{ baseline: compare === "off" ? undefined : baselines?.[compare], compare, lens: lensOn, changedOnly: changedOnly && compare !== "off" }} />
          </>
        )}
        {tab === "glossary" && <GlossaryEditor {...common} />}
        {tab === "mindmap" && <MindmapEditor {...common} basePath={base} />}
        {tab === "summary" && <SummaryEditor {...common} />}
        {tab === "quiz" && <QuizEditor {...common} />}
        {tab === "flashcards" && <FlashcardEditor {...common} />}
        {tab === "qa" && <QaEditor {...common} />}
        {tab === "tables" && <TablesEditor {...common} />}
        {tab === "english" && bilingual && <EnglishEditor {...common} busy={writingEnglish} onMake={writeEnglish} />}
        {tab === "audio" && <AudioScript draft={draft} />}
        {tab === "lesson" && <LessonEditor {...common} basePath={base} progress={lessonAt} onMake={() => writeLesson()} onWrite={writeLesson} onApprove={approveLesson} />}
        {tab === "lesson" && draft.lesson && (CHAPTER_LANGUAGES as readonly string[]).includes(own) && <LanguageEditor key={own} {...languageProps} code={own} />}
        {tab === "preview" && <Preview draft={draft} />}
        </>}
      </JumpContext.Provider>
      </BookProvider>
      </FigureBase.Provider>
    );
  }

  const hasDraft = !!draft && !sourceStep && !processing;
  const st = chapter.status;
  const after = (states: ChapterProject["status"][]) => states.includes(st);
  const mapProblems = draft ? outlineProblems(draft.mindmap.nodes).length : 0;
  const checklist: CheckItem[] = [
    { key: "source", ok: chapter.sourceIds.length > 0, label: t("checkSource") },
    { key: "draft", ok: !!draft && !processing, working: chapter.status === "drafting", label: t("checkDraft") },
    { key: "flags", ok: !!draft && blockers === 0, label: t("checkFlags"), detail: draft ? t("checkLeft", { n: blockers }) : undefined },
    { key: "map", ok: !!draft && mapProblems === 0, label: t("checkMap"), detail: mapProblems ? t("checkLeft", { n: mapProblems }) : undefined },
    { key: "approved", ok: after(["approved", "building", "built", "published"]), label: t("checkApproved") },
    { key: "built", ok: after(["built", "published"]), label: t("checkBuilt") },
    { key: "published", ok: st === "published", label: t("checkPublished") },
  ];
  const rail = (i: number, name: "panelSources" | "panelOutputs") => (
    <button className="pane-rail" aria-expanded="false" onClick={() => panes.toggle(i)} aria-label={t("paneShow", { name: t(name) })}>
      <span className="pane-rail-label">{t(name)}</span>
    </button>
  );
  const openFlags = filterFlags(rows, "open").length;
  const locked = isReviewer ? t("reviewerReadOnly") : lock.mine ? "" : lock.expiresAt ? (lock.holderName ? t("lockHolder", { name: lock.holderName, time: fmtTime(lock.expiresAt) }) : t("lockOther", { time: fmtTime(lock.expiresAt) })) : canEdit ? t("lockNone") : "";
  const wideHead = folded && hasDraft;
  const sentences = draft?.content.paragraphs.flatMap((x) => x.sentences) ?? [];
  const verified = sentences.length ? Math.round((sentences.filter((x) => x.status === "verified").length / sentences.length) * 100) : 0;
  const reload = save === "conflict" && <button className="small" onClick={() => { dirty.current = 0; void loadDraft(); setSave("saved"); }}>{t("reload")}</button>;
  const editAgain = !canEdit && !isReviewer && <button className="ch-edit-again" onClick={() => setEditing(true)}><Icon name="pen" size={18} /> {t("editAgain")}</button>;
  const readOnlyChip = !canEdit && <span className="chip ok">{t("readOnlyState", { status: statusLabel(chapter.status) })}</span>;
  const savedChip = <span className={save === "saved" ? "chip ok ch-saved" : "chip warn ch-saved"}>{save === "saved" ? "✓" : "…"} {saveText}</span>;
  const lockText = <>{canEdit && lock.mine && <span className="muted">{t("lockMine")}</span>}{locked && <span className="muted">{locked}</span>}</>;
  const outputsTitle: Key = reviewable ? "reviewApprove" : st === "approved" || st === "building" ? "buildPackage" : st === "built" ? "stepPublish" : st === "published" ? "publishedTitle" : "workflow";
  const openOutput = (id: string) => { setTab(id as Tab); setPanel("review"); };
  const canReplace = ["created", "sources_added", "failed"].includes(chapter.status) || reviewable;

  return (
    <div className="page chapter-page">
      <SourceViewer basePath={base} source={viewing} open={viewOpen} onClose={() => setViewOpen(false)} />
      <Breadcrumb items={[...classCrumbs(cls, classCode), { label: chapter.title }]} />
      <header className="ch-head">
        <div>
          <h1>{chapter.title}</h1>
          {cls && <p>{cls.name.toLowerCase().includes(cls.subject.toLowerCase()) ? cls.name : `${cls.name} • ${cls.subject}`}</p>}
        </div>
        <div className="ch-actions">
          {chapter.status === "drafting" ? <span className="chip sel">{t("statusDrafting")}</span> : <StatusChip status={chapter.status} />}
          {!isReviewer && canRestart(chapter) && (
            <div className="ch-restart">
              <RestartChapter classCode={classCode} chapter={chapter} before={stopAutosave} onRestarted={restarted} />
              <small>{t("teachersOnly")}</small>
            </div>
          )}
        </div>
      </header>
      <ChapterSteps steps={STEP_ORDER} current={step} percent={chapter.status === "drafting" ? chapter.job?.percent ?? 0 : undefined} />
      <ErrorAlert error={error} />
      {chapter.status === "failed" && chapter.error && <div className="alert" role="alert"><strong>{t("failedTitle")}:</strong> {chapter.error.title}. {chapter.error.detail}</div>}

      <div className="ws-tabs" role="tablist" aria-label="Panels">
        {(["sources", "review", "outputs"] as Panel[]).map((p) => (
          <button key={p} role="tab" aria-selected={panel === p} onClick={() => setPanel(p)}>{t(p === "sources" ? "tabSources" : p === "review" ? "tabReview" : "tabOutputs")}</button>
        ))}
      </div>

      <div className="ws" data-active={panel} data-wide={wide} ref={wsRef} style={wide ? { gridTemplateColumns: gridColumns(panes.layout) } : undefined}>
        {wide && panes.layout.collapsed[0] ? rail(0, "panelSources") : (
        <aside className="panel panel-sources" aria-labelledby="ps-h">
          <div className="panel-head">
            <h2 id="ps-h" className="panel-title">{t("panelSources")}</h2>
            {wide && <button className="small ghost pane-hide" aria-expanded="true" onClick={() => panes.toggle(0)} aria-label={t("paneHide", { name: t("panelSources") })}>⟨</button>}
          </div>
          <section className="ch-card" aria-labelledby="src-h">
            <h3 id="src-h">{t("sourceCard")}</h3>
            <p className="muted">{chapter.sourceIds.length ? t("sourceStatus", { n: chapter.sourceIds.length }) : t("sourceNone")}</p>
            {chapter.sourceIds.length > 0 && sources.length > 0 && <SourceList sources={sources} onView={openViewer} />}
            {chapter.sourceIds.length > 0 && (
              <button className="small ch-replace" disabled={!canReplace} onClick={() => setShowSources(!showSources)}><Icon name="upload" size={16} /> {t("replaceSource")}</button>
            )}
            {chapter.sourceIds.length > 0 && !canReplace && <p className="hint">{t("replaceDisabled")}</p>}
          </section>
          {hasDraft && draft && (
            <>
              <section className="ch-card" aria-labelledby="out-h">
                <h3 id="out-h">{t("outline")}</h3>
                <p className="muted">{t("outlineHelp")}</p>
                <Outline paragraphs={draft.content.paragraphs} counts={counts} target={target} onJump={(id) => jump(id)} />
              </section>
              <section className="ch-card" aria-labelledby="flag-h">
                <div className="ch-card-head">
                  <div>
                    <h3 id="flag-h">{t("flagReview")}</h3>
                    <p className="muted">{t("flagsFound", { n: rows.length })} • {openFlags ? t("flagsOpenN", { n: openFlags }) : t("flagsAllResolved")}</p>
                  </div>
                  <span className={openFlags ? "ch-shield open" : "ch-shield"}><Icon name={openFlags ? "alert" : "shield"} size={28} /></span>
                </div>
                <div role="radiogroup" aria-label={t("flagsTitle")} className="ch-filters">
                  {(["all", "open", "resolved"] as FlagFilter[]).map((f) => (
                    <label key={f}>
                      <input type="radio" name="flt" checked={filter === f} onChange={() => setFilter(f)} />
                      <span>{f === "all" ? t("filterAllN", { n: rows.length }) : f === "open" ? t("filterOpenN", { n: openFlags }) : t("filterResolved")}</span>
                    </label>
                  ))}
                </div>
                {filter === "open" ? (queue.length === 0 ? <p className="muted">{t("flagsEmpty")}</p> : (
                  <>
                    <p className="hint" role="status">{t("triageCount", { n: queue.length })}</p>
                    <ol className="triage">
                      {queue.map((q) => (
                        <li className="card" key={q.key} aria-current={target === q.key || target === q.sentenceId ? "true" : undefined}>
                          <p style={{ margin: 0 }}>
                            <strong>{shortId(q.sentenceId ?? q.paragraphId)}</strong>{" "}
                            {q.kinds.map((k) => <span key={k} className={`chip ${q.blocking ? "bad" : ""}`}>{k.replaceAll("_", " ")}</span>)}
                            {q.blocking && <span className="chip bad">{t("blocking")}</span>}
                          </p>
                          <p style={{ margin: "4px 0" }}>{shortId(q.messages.join(" · "))}</p>
                          <div className="row">
                            <button className="small" onClick={() => jump(q.paragraphId, q.sentenceId, true)}>{t("jump")}</button>
                            {q.flagIds.length > 0 && <button className="small" disabled={readOnly} onClick={() => q.flagIds.forEach((id) => resolve(id, true))}>{t("resolve")}</button>}
                          </div>
                        </li>
                      ))}
                    </ol>
                  </>
                )) : filterFlags(rows, filter).length === 0 ? <p className="muted">{t("flagsEmpty")}</p> : (
                  <ul style={{ listStyle: "none", padding: 0 }}>
                    {filterFlags(rows, filter).map((r) => (
                      <li className="card" key={r.id} style={{ padding: 12 }}>
                        <p style={{ margin: 0 }}><span className={`chip ${r.blocking && !r.resolved ? "bad" : ""}`}>{r.kind.replaceAll("_", " ")}</span> {r.blocking && !r.resolved && <span className="chip bad">{t("blocking")}</span>} {r.resolved && <span className="chip ok">✓ {t("filterResolved")}</span>}</p>
                        <p style={{ margin: "4px 0" }}>{shortId(r.message)}</p>
                        <div className="row">
                          {r.paragraphId && <button className="small" onClick={() => jump(r.paragraphId!, r.sentenceId)}>{t("jump")}</button>}
                          <button className="small" disabled={readOnly} onClick={() => resolve(r.id, !r.resolved)}>{r.resolved ? t("reopen") : t("resolve")}</button>
                        </div>
                      </li>
                    ))}
                  </ul>
                )}
              </section>
            </>
          )}
        </aside>
        )}
        {wide && <Splitter label={t("paneResize", { a: t("panelSources"), b: t("panelReview") })} layout={panes.layout} gap={0} container={wsRef} onResize={panes.resize} onShare={panes.setShare} />}

        <section className="panel panel-review" aria-labelledby="pr-h">
          <header className="ch-review-head">
            {wideHead ? (
              <div className="ch-wide-head">
                <div>
                  <div className="ch-wide-title">
                    <h2 id="pr-h" className="panel-title">{t("panelReview")}</h2>
                    <div className="ch-save" role="status" aria-live="polite">{readOnlyChip}{savedChip}{reload}{lockText}</div>
                  </div>
                  <p>{t("reviewCounts", { paragraphs: draft!.content.paragraphs.length, items: sentences.length, pct: verified })}</p>
                </div>
                {editAgain}
              </div>
            ) : (
              <>
                <h2 id="pr-h" className="panel-title">{t("panelReview")}</h2>
                {hasDraft && (
                  <div className="ch-state">
                    <div className="ch-save" role="status" aria-live="polite">{savedChip}{reload}{readOnlyChip}{lockText}</div>
                    {editAgain}
                  </div>
                )}
              </>
            )}
            {hasDraft && draft && (
              <LanguageBar draft={draft} current={language} english={tab === "english"} readOnly={!canEdit || !lock.mine} busy={translating}
                onPick={(code) => { setLanguage(code); if (code === "class" && tab === "english") setTab("text"); }}
                onEnglish={() => { setLanguage("class"); setTab("english"); }}
                onAdd={(code) => { void run(async () => { await makeLanguage(code); setLanguage(code); }); }} />
            )}
            {hasDraft && language === "class" && (
              <nav className={wideHead ? "ch-tabs wide" : "ch-tabs"} aria-label={t("panelOutputs")}>
                {tabs.map((id) => <button key={id} aria-pressed={tab === id} onClick={() => setTab(id)}>{wideHead && <Icon name={TAB_ICON[id]} size={17} />}{t(TAB_LABEL[id])}</button>)}
              </nav>
            )}
          </header>
          <div className={wideHead && tab === "text" ? "ch-review-body table" : "ch-review-body"} role="region" aria-label={t("panelReview")} tabIndex={0}>
            {centre}
          </div>
        </section>
        {wide && <Splitter label={t("paneResize", { a: t("panelReview"), b: t("panelOutputs") })} layout={panes.layout} gap={1} container={wsRef} onResize={panes.resize} onShare={panes.setShare} />}

        {wide && panes.layout.collapsed[2] ? rail(2, "panelOutputs") : (
        <aside className="panel panel-outputs" aria-labelledby="po-h">
          <div className="panel-head">
            <h2 id="po-h" className="panel-title">{t(outputsTitle)}</h2>
            {wide && <button className="small ghost pane-hide" aria-expanded="true" onClick={() => panes.toggle(2)} aria-label={t("paneHide", { name: t("panelOutputs") })}>⟩</button>}
          </div>
          <section className="ch-card ch-action" aria-label={t("workflow")}>
            {(reviewable || chapter.status === "approved" || chapter.status === "building" || chapter.status === "built" || chapter.status === "published") ? (
              <div className="stack">
                {reviewable && !isReviewer && (
                  <div>
                    <p className="muted">{t("approveHelp")}</p>
                    {blockers > 0 && <p className="notice" role="status">{t("approveBlocked", { n: blockers })}</p>}
                    <p>{t("approveAs", { name: me?.name ?? "" })}</p>
                    <button className="primary ch-main" disabled={busy || blockers > 0 || readOnly} onClick={() => void approve()}><Icon name="check" size={18} /> {t("approveButton")}</button>
                  </div>
                )}
                {chapter.status === "approved" && (
                  <div>
                    <h3 role="status">{t("approvedTitle", { name: draft?.review.approvedBy ?? "" })}</h3>
                    {!isReviewer && (
                      <>
                        <p className="muted">{t("buildHelp")}</p>
                        {bilingual && <p className="muted" role="note">{t(englishState(draft).checked ? "enIncluded" : "enNotIncluded")}</p>}
                        {draft && <p className="muted" role="note">{t(!draft.lesson ? "lsNoneInBuild" : lessonApproved(draft) ? "lsIncluded" : "lsNotIncluded")}</p>}
                        {draft && languageNotes(draft).map((note) => <p key={note} className="muted" role="note">{note}</p>)}
                        <button className="primary ch-main" disabled={busy} onClick={() => void build()}><Icon name="tools" size={18} /> {t("buildButton")}</button>
                      </>
                    )}
                  </div>
                )}
                {chapter.status === "building" && <JobProgress job={chapter.job} title={t("buildingTitle")} help={t("buildHelp")} />}
                {chapter.status === "built" && !isReviewer && (
                  <div>
                    <h3>{t("builtTitle")}</h3>
                    <p className="muted">{t("publishHelp")}</p>
                    <PublishStep base={base} className={cls?.name ?? classCode} busy={busy} onPublish={(body) => void publish(body)} />
                  </div>
                )}
                {chapter.status === "published" && (
                  <div role="status">
                    <h3>✓ {t("publishedTitle")}</h3>
                    <p>{t("publishedVersion", { v: published?.version ?? chapter.publishedVersion ?? 1 })}</p>
                    {published && published.also.length > 0 && <p>{t("publishedAlso", { names: published.also.map((c) => c.name).join(", ") })}</p>}
                    {published?.failed.map((c) => <p key={c.classCode} className="notice bad">{t("publishFailedFor", { name: c.name, detail: c.detail })}</p>)}
                    {chapter.delivery && <Delivery {...chapter.delivery} />}
                    <button onClick={() => setEditing(true)}>{t("editAgain")}</button>
                    {!isReviewer && <PublishStep key={published?.also.length ?? 0} base={base} className={cls?.name ?? classCode} again busy={busy} onPublish={(body) => void publish(body)} />}
                  </div>
                )}
              </div>
            ) : <p className="muted">{t("approveHelp")}</p>}
          </section>

          <PublishChecklist items={checklist} />

          {hasDraft && (
            <OutputState active={tab} onOpen={openOutput}
              outputs={[...TILES.filter(([id]) => offered(id)).map(([id, label]) => ({ id, label: t(label), state: tileState(id) })), { id: "preview", label: t("tilePreview") }]} />
          )}
        </aside>
        )}
      </div>
    </div>
  );
}
