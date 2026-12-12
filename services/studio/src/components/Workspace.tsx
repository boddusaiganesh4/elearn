"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { Breadcrumb } from "@/components/ui";
import { t, type Key } from "@/i18n";
import { ErrorAlert, Field, Loading, StatusChip, fmtTime, DictateNote } from "@/components/common";
import { type ReviewView, FlashcardEditor, GlossaryEditor, MindmapEditor, QaEditor, QuizEditor, SummaryEditor, TablesEditor, TextEditor } from "@/components/editors";
import { Preview } from "@/components/Preview";
import { canRestart, RestartChapter } from "@/components/RestartChapter";
import { JobProgress, SourcesStep } from "@/components/Steps";
import { PipelineView } from "@/components/PipelineView";
import { SourceList } from "@/components/SourceList";
import { api, ApiProblem, chapterPath, get, messageOf, post } from "@/lib/web/api";
import { filterFlags, flagCountByParagraph, flagRows, openBlockers, type FlagFilter } from "@/lib/web/flags";
import { flagSentence, stepQueue, triageQueue, verifySentence } from "@/lib/web/review";
import { outlineProblems } from "@/lib/web/outline";
import { tabHolder } from "@/lib/web/session";
import { setQuery, useUrlParam } from "@/lib/web/urlState";
import { gridColumns, Splitter, usePaneLayout } from "@/components/Panes";
import { useSizeClass } from "@/lib/web/sizeClass";
import { classRoleOf, useMe } from "@/lib/web/me";
import type { Baselines, ChapterProject, ClassView, Draft, SourceView } from "@/lib/types";

const TABS = ["text", "glossary", "mindmap", "summary", "quiz", "flashcards", "qa", "tables", "audio", "preview"] as const;
type Tab = (typeof TABS)[number];
const PANELS = ["sources", "review", "outputs"] as const;
type Panel = (typeof PANELS)[number];
type SaveState = "saved" | "saving" | "unsaved" | "blocked" | "conflict" | { error: string };
type LockState = { mine: boolean; expiresAt?: string; holderName?: string };
const lockedBy = (e: ApiProblem): LockState => ({ mine: false, expiresAt: e.problem.expiresAt as string | undefined, holderName: e.problem.holderName as string | undefined });

const TILES: [Tab, Key, Key][] = [
  ["text", "tileText", "stepReview"], ["glossary", "tileGlossary", "tileGlossary"], ["mindmap", "tileMindmap", "tileMindmap"],
  ["summary", "tileSummary", "tileSummary"], ["quiz", "tileQuiz", "tileQuiz"], ["flashcards", "tileFlashcards", "tileFlashcards"],
  ["qa", "tileQa", "tileQa"], ["tables", "tileTables", "tileTables"], ["audio", "tileAudio", "tileAudio"],
];

const STEP_ORDER = ["stepSources", "stepDraft", "stepReview", "stepApprove", "stepBuild", "stepPreview", "stepPublish"] as const;

function currentStep(status: ChapterProject["status"]): number {
  switch (status) {
    case "created": case "sources_added": case "failed": return 0;
    case "drafting": return 1;
    case "draft_ready": case "in_review": return 2;
    case "approved": return 4;
    case "building": return 4;
    case "built": return 6;
    default: return 6;
  }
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
  const [form, setForm] = useState({ changelog: "" });
  const [published, setPublished] = useState<{ version: number } | null>(null);
  const [sources, setSources] = useState<SourceView[]>([]);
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
  const readOnly = !canEdit || !lock.mine;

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
    const next = structuredClone(draftRef.current);
    fn(next);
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

  // ---------------------------------------------------------------- workflow actions
  async function run(fn: () => Promise<unknown>) {
    setBusy(true);
    setError(null);
    try { await fn(); } catch (e) { setError(e); } finally { setBusy(false); }
  }
  const generate = (confirmRegenerate: boolean) => post(`${base}/draft/generate`, confirmRegenerate ? { confirmRegenerate: true } : {}).then(async () => { draftRef.current = null; setDraft(null); revRef.current = 0; setShowSources(false); await loadChapter(); });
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
  const secondReview = () => run(async () => { await post(`${base}/second-review`); await loadChapter(); await loadDraft(); });
  const build = () => run(async () => { await post(`${base}/build`); await loadChapter(); });
  const publish = () => run(async () => { setPublished(await post(`${base}/publish`, { changelog: form.changelog })); await loadChapter(); });

  // ---------------------------------------------------------------- review keys (plan 5.2): J/K next and previous item, V verified, E edit, F flag
  const keysRef = useRef<(e: KeyboardEvent) => void>(() => undefined);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => keysRef.current(e);
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, []);

  // ---------------------------------------------------------------- render
  if (!chapter) return <div className="page">{error ? <ErrorAlert error={error} /> : <Loading />}</div>;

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
    if (edited.has(tile)) return { text: t("statusEdited"), cls: "sel" };
    const needs = tile === "text" ? blockers > 0 : tile === "glossary" ? !!draft?.glossary.terms.some((x) => x.status === "proposed") : tile === "mindmap" ? !!draft && outlineProblems(draft.mindmap.nodes).length > 0 : false;
    return needs ? { text: t("statusNeedsReview"), cls: "warn" } : { text: t("statusGenerated"), cls: "ok" };
  };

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
        restarted={chapter.status === "sources_added" && chapter.draftRevision > 0}
        onChanged={() => void loadChapter()} onGenerate={(c) => generate(c)} />
    );
  } else if (!draft) {
    centre = <Loading />;
  } else {
    const common = { draft, update, readOnly };
    centre = (
      <>
        <div className="sticky-status" role="status" aria-live="polite">
          <span className="chip">{save === "saved" ? "✓" : "…"} {saveText}</span>{" "}
          {save === "conflict" && <button className="small" onClick={() => { dirty.current = 0; void loadDraft(); setSave("saved"); }}>{t("reload")}</button>}
          <span className="muted"> {isReviewer ? t("reviewerReadOnly") : lock.mine ? t("lockMine") : lock.expiresAt ? (lock.holderName ? t("lockHolder", { name: lock.holderName, time: fmtTime(lock.expiresAt) }) : t("lockOther", { time: fmtTime(lock.expiresAt) })) : canEdit ? t("lockNone") : ""}</span>
        </div>
        {!canEdit && !isReviewer && <div className="info"><button onClick={() => setEditing(true)}>{t("editAgain")}</button></div>}
        {tab === "text" && (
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
              <button className="small" aria-pressed={lensOn} onClick={() => setLensOn(!lensOn)}>{t("confidenceLens")}</button>
            </div>
            <p className="hint keys-hint">{t("reviewKeys")}</p>
            {canEdit && <DictateNote />}
            <TextEditor {...common} level={level} target={target}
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
        {tab === "audio" && <p>{t("audioHelp")}</p>}
        {tab === "preview" && <Preview draft={draft} />}
      </>
    );
  }

  const hasDraft = !!draft && !sourceStep && !processing;
  const st = chapter.status;
  const after = (states: ChapterProject["status"][]) => states.includes(st);
  const mapProblems = draft ? outlineProblems(draft.mindmap.nodes).length : 0;
  const checklist: CheckItem[] = [
    { key: "source", ok: chapter.sourceIds.length > 0, label: t("checkSource") },
    { key: "draft", ok: !!draft && !processing, working: chapter.status === "drafting", label: t("checkDraft") },
    { key: "flags", ok: !!draft && blockers === 0, label: t("checkFlags"), detail: draft && blockers ? t("checkLeft", { n: blockers }) : undefined },
    { key: "map", ok: !!draft && mapProblems === 0, label: t("checkMap"), detail: mapProblems ? t("checkLeft", { n: mapProblems }) : undefined },
    { key: "approved", ok: after(["approved", "building", "built", "published"]), label: t("checkApproved") },
    { key: "second", ok: !!draft?.review.secondReviewer, label: t("checkSecond"), optional: true },
    { key: "licence", ok: chapter.license?.redistributable !== false, label: t("checkLicence"), optional: true },
    { key: "built", ok: after(["built", "published"]), label: t("checkBuilt") },
    { key: "published", ok: st === "published", label: t("checkPublished") },
  ];
  const rail = (i: number, name: "panelSources" | "panelOutputs") => (
    <button className="pane-rail" aria-expanded="false" onClick={() => panes.toggle(i)} aria-label={t("paneShow", { name: t(name) })}>
      <span className="pane-rail-label">{t(name)}</span>
    </button>
  );
  return (
    <div className="page">
      <Breadcrumb items={[{ href: "/", label: t("navClasses") }, { href: `/classes/${classCode}`, label: cls?.name ?? classCode }, { label: chapter.title }]} />
      <div className="row" style={{ justifyContent: "space-between" }}>
        <h1>{chapter.title}</h1>
        <div className="row">
          {chapter.status === "drafting" ? <span className="chip sel">{t("statusDrafting")}</span> : <StatusChip status={chapter.status} />}
          {!isReviewer && canRestart(chapter) && <RestartChapter classCode={classCode} chapter={chapter} before={stopAutosave} onRestarted={restarted} />}
        </div>
      </div>
      <ol className="steps flow" aria-label={t("workflow")}>
        {STEP_ORDER.map((s, i) => (
          <li key={s} aria-current={i === step ? "step" : undefined} className={i < step ? "done" : i === step && chapter.status === "drafting" ? "working" : undefined}>
            {i + 1}. {t(s)}{i < step ? " ✓" : ""}{i === step && chapter.status === "drafting" ? ` (${chapter.job?.percent ?? 0}%)` : ""}
          </li>
        ))}
      </ol>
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
            {wide && <button className="small ghost" aria-expanded="true" onClick={() => panes.toggle(0)} aria-label={t("paneHide", { name: t("panelSources") })}>⟨</button>}
          </div>
          <div className="card" style={{ background: "var(--subtle)" }}>
            <strong>{t("sourceCard")}</strong>
            <p className="muted">{chapter.sourceIds.length ? t("sourceStatus", { n: chapter.sourceIds.length }) : t("sourceNone")}</p>
            {chapter.sourceIds.length > 0 && sources.length > 0 && <SourceList sources={sources} />}
            {chapter.sourceIds.length > 0 && <button className="small" disabled={!["created", "sources_added", "failed"].includes(chapter.status) && !reviewable} onClick={() => setShowSources(!showSources)}>{t("replaceSource")}</button>}
            {chapter.sourceIds.length > 0 && !["created", "sources_added", "failed"].includes(chapter.status) && !reviewable && <p className="hint">{t("replaceDisabled")}</p>}
          </div>
          {hasDraft && draft && (
            <>
              <h3>{t("outline")}</h3>
              <ul className="outline">
                {draft.content.paragraphs.map((p) => (
                  <li key={p.id}>
                    <button aria-current={target === p.id} onClick={() => jump(p.id)}>
                      <span lang={lang}>{p.id} · {p.kind}</span>
                      {counts.get(p.id) ? <span className="chip warn">⚑ {counts.get(p.id)}</span> : null}
                    </button>
                  </li>
                ))}
              </ul>
              <h3>{t("flagsTitle")}</h3>
              <div role="radiogroup" aria-label={t("flagsTitle")} className="row">
                {(["open", "resolved", "all"] as FlagFilter[]).map((f) => (
                  <label key={f} style={{ fontWeight: 400 }}><input type="radio" name="flt" checked={filter === f} onChange={() => setFilter(f)} /> {t(f === "open" ? "filterOpen" : f === "resolved" ? "filterResolved" : "filterAll")}</label>
                ))}
              </div>
              {filter === "open" ? (queue.length === 0 ? <p className="muted">{t("flagsEmpty")}</p> : (
                <>
                  <p className="hint" role="status">{t("triageCount", { n: queue.length })}</p>
                  <ol className="triage">
                    {queue.map((q) => (
                      <li className="card" key={q.key} aria-current={target === q.key || target === q.sentenceId ? "true" : undefined}>
                        <p style={{ margin: 0 }}>
                          <strong>{q.sentenceId ?? q.paragraphId}</strong>{" "}
                          {q.kinds.map((k) => <span key={k} className={`chip ${q.blocking ? "bad" : ""}`}>{k.replaceAll("_", " ")}</span>)}
                          {q.blocking && <span className="chip bad">{t("blocking")}</span>}
                        </p>
                        <p style={{ margin: "4px 0" }}>{q.messages.join(" · ")}</p>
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
                      <p style={{ margin: "4px 0" }}>{r.message}</p>
                      <div className="row">
                        {r.paragraphId && <button className="small" onClick={() => jump(r.paragraphId!, r.sentenceId)}>{t("jump")}</button>}
                        <button className="small" disabled={readOnly} onClick={() => resolve(r.id, !r.resolved)}>{r.resolved ? t("reopen") : t("resolve")}</button>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </>
          )}
        </aside>
        )}
        {wide && <Splitter label={t("paneResize", { a: t("panelSources"), b: t("panelReview") })} layout={panes.layout} gap={0} container={wsRef} onResize={panes.resize} onShare={panes.setShare} />}

        <section className="panel panel-review" aria-labelledby="pr-h">
          <h2 id="pr-h" className="panel-title">{t("panelReview")}</h2>
          {centre}
        </section>
        {wide && <Splitter label={t("paneResize", { a: t("panelReview"), b: t("panelOutputs") })} layout={panes.layout} gap={1} container={wsRef} onResize={panes.resize} onShare={panes.setShare} />}

        {wide && panes.layout.collapsed[2] ? rail(2, "panelOutputs") : (
        <aside className="panel panel-outputs" aria-labelledby="po-h">
          <div className="panel-head">
            <h2 id="po-h" className="panel-title">{t("panelOutputs")}</h2>
            {wide && <button className="small ghost" aria-expanded="true" onClick={() => panes.toggle(2)} aria-label={t("paneHide", { name: t("panelOutputs") })}>⟩</button>}
          </div>
          <PublishChecklist items={checklist} />
          <div className="card" style={{ background: "var(--subtle)" }}>
            <h3>{t("workflow")}</h3>
            {chapter.license && !chapter.license.redistributable && <p className="notice" role="note">{t("licenceWarning")}</p>}
            {(reviewable || chapter.status === "approved" || chapter.status === "building" || chapter.status === "built" || chapter.status === "published") ? (
              <div className="stack">
                {reviewable && !isReviewer && (
                  <div>
                    <p className="hint">{t("approveHelp")}</p>
                    {blockers > 0 && <p className="notice" role="status">{t("approveBlocked", { n: blockers })}</p>}
                    <p>{t("approveAs", { name: me?.name ?? "" })}</p>
                    <button className="primary" disabled={busy || blockers > 0 || readOnly} onClick={() => void approve()}>1. {t("approveButton")}</button>
                  </div>
                )}
                {chapter.status === "approved" && (
                  <div>
                    <p role="status">✓ {t("approvedDone", { name: draft?.review.approvedBy ?? "" })}</p>
                    {draft?.review.secondReviewer ? <p role="status">{t("secondReviewDone", { name: draft.review.secondReviewer })}</p>
                      : draft && me?.name.toLowerCase() !== draft.review.approvedBy?.toLowerCase() && (
                        <div>
                          <p className="hint">{t("secondReviewHelp")}</p>
                          <button disabled={busy} onClick={() => void secondReview()}>{t("secondReviewButton")}</button>
                        </div>
                      )}
                    {!isReviewer && (
                      <>
                        <p className="hint">{t("buildHelp")}</p>
                        <button className="primary" disabled={busy} onClick={() => void build()}>2. {t("buildButton")}</button>
                      </>
                    )}
                  </div>
                )}
                {chapter.status === "building" && <JobProgress job={chapter.job} title={t("buildingTitle")} help={t("buildHelp")} />}
                {chapter.status === "built" && !isReviewer && (
                  <div>
                    <h3>{t("builtTitle")}</h3>
                    <p className="hint">{t("publishHelp")}</p>
                    {chapter.license && !chapter.license.redistributable && <p className="notice">{t("redistWarn")}</p>}
                    <Field id="cl" label={t("changelog")}><textarea id="cl" value={form.changelog} onChange={(e) => setForm({ ...form, changelog: e.target.value })} /></Field>
                    <button className="primary" disabled={busy} onClick={() => void publish()}>3. {t("publishButton")}</button>
                  </div>
                )}
                {chapter.status === "published" && (
                  <div role="status">
                    <h3>✓ {t("publishedTitle")}</h3>
                    <p>{t("publishedVersion", { v: published?.version ?? chapter.publishedVersion ?? 1 })}</p>
                    <button onClick={() => setEditing(true)}>{t("editAgain")}</button>
                  </div>
                )}
              </div>
            ) : <p className="muted">{t("approveHelp")}</p>}
          </div>

          {hasDraft && (
            <div className="tile-grid" role="group" aria-label={t("panelOutputs")}>
              {TILES.map(([id, label]) => {
                const st = tileState(id);
                return (
                  <button key={id} className="tile" aria-pressed={tab === id} onClick={() => { setTab(id); setPanel("review"); }}>
                    <strong>{t(label)}</strong>
                    <span className={`chip ${st.cls}`}>{st.text}</span>
                  </button>
                );
              })}
              <button className="tile" aria-pressed={tab === "preview"} onClick={() => { setTab("preview"); setPanel("review"); }}>
                <strong>{t("tilePreview")}</strong>
                <span className="chip">{t("previewReader")}</span>
              </button>
            </div>
          )}
        </aside>
        )}
      </div>
    </div>
  );
}

type CheckItem = { key: string; ok: boolean; label: string; detail?: string; optional?: boolean; working?: boolean };

/** Sticky publish checklist (plan 5.2): what is done and what still blocks publishing, in plain words. */
function PublishChecklist({ items }: { items: CheckItem[] }) {
  const done = items.filter((i) => i.ok).length;
  return (
    <section className="checklist card" aria-labelledby="cl-h">
      <div className="row" style={{ justifyContent: "space-between" }}>
        <h3 id="cl-h" style={{ margin: 0 }}>{t("checklistTitle")}</h3>
        <span className="chip">{t("checklistDone", { done, total: items.length })}</span>
      </div>
      <ul>
        {items.map((i) => (
          <li key={i.key} className={i.ok ? "ok" : i.working ? "working" : i.optional ? "optional" : "todo"}>
            <span aria-hidden="true" className="mark">{i.ok ? "✓" : i.working ? "⧗" : i.optional ? "○" : "•"}</span>
            <span>
              {i.label}
              <span className="sr-only">: {i.ok ? t("checkDone") : i.optional ? t("checkOptional") : t("checkTodo")}</span>
              {i.detail && <span className="hint"> · {i.detail}</span>}
            </span>
          </li>
        ))}
      </ul>
    </section>
  );
}
