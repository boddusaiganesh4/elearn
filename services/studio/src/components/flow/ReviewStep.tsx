"use client";

/**
 * The checking screen, arranged like the student app: the languages across the top, the sections down the side, the
 * section being checked in the middle as a student meets it, and the student's phone beside it. One rule runs the page:
 * every piece of text has a path, and the chosen language fills it in (lib/web/reviewLines.ts). The detailed editors
 * (adding cards, moving branches, the line-by-line table) stay one press away, under "More tools".
 */
import { Fragment, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { ErrorAlert } from "@/components/common";
import type { Cover } from "@/components/flow/Cover";
import { Icon, type IconName } from "@/components/icons";
import { Overview, languageLabel, type SectionInfo } from "@/components/review/Overview";
import { Phone } from "@/components/review/Phone";
import { ReviewContext, type Review } from "@/components/review/Field";
import { AskView, CardsView, ListenView, MapView, PagesView, QuizView, ReadView, SummaryView, WordsView, type At, type Level } from "@/components/review/Sections";
import { t, type Key } from "@/i18n";
import { englishState } from "@/lib/english";
import { openItems } from "@/lib/lesson";
import { CHAPTER_LANGUAGES, ownName, translationState } from "@/lib/translations";
import { plainText } from "@/lib/web/markers";
import { APP_NAMES, englishLines, issuesIn, lineValue, sectionOf, SECTION_IDS, type SectionId } from "@/lib/web/reviewLines";
import type { Draft, PageMode } from "@/lib/types";

export type ReviewSection = "overview" | "preview" | SectionId;

const INFO: Record<SectionId, { name: Key; help: Key; unit: Key; tools: Key; icon: IconName }> = {
  text: { name: "rvRead", help: "rvHelpRead", unit: "rvUnitParts", tools: "rvLineByLine", icon: "classes" },
  mindmap: { name: "rvMap", help: "rvHelpMap", unit: "rvUnitCards", tools: "rvMapTools", icon: "nodes" },
  flashcards: { name: "rvCards", help: "rvHelpCards", unit: "rvUnitCards", tools: "rvTools", icon: "bolt" },
  quiz: { name: "rvQuiz", help: "rvHelpQuiz", unit: "rvUnitQuestions", tools: "rvTools", icon: "help" },
  summary: { name: "rvSummary", help: "rvHelpSummary", unit: "rvUnitBlocks", tools: "rvTools", icon: "list" },
  glossary: { name: "rvWords", help: "rvHelpWords", unit: "rvUnitWords", tools: "rvTools", icon: "glossary" },
  lesson: { name: "rvListen", help: "rvHelpListen", unit: "rvUnitTopics", tools: "rvTools", icon: "headphones" },
  qa: { name: "rvAsk", help: "rvHelpAsk", unit: "rvUnitAnswers", tools: "rvTools", icon: "chat" },
  pages: { name: "rvPages", help: "rvHelpPages", unit: "rvUnitPages", tools: "rvTools", icon: "file" },
};
const PATH: SectionId[] = ["text", "mindmap", "flashcards", "quiz"];

const countOf = (d: Draft): Record<SectionId, number> => ({
  text: d.content.paragraphs.length, mindmap: d.mindmap.nodes.length, flashcards: d.study.flashcards.length, quiz: d.study.quiz.length,
  summary: 1 + (d.study.workedExamples?.length ?? 0) + (d.study.comparisonTables?.length ?? 0), glossary: d.glossary.terms.length,
  lesson: d.lesson?.topics.length ?? 0, qa: d.qa.items.length, pages: d.content.pages?.length ?? 0,
});

export function ReviewStep(props: {
  draft: Draft;
  /** The language being looked at; the class language is its own code. */
  code: string;
  onCode: (code: string) => void;
  section: ReviewSection;
  onSection: (section: ReviewSection) => void;
  /** The text cannot be typed over now. */
  readOnly: boolean;
  /** This teacher holds the draft: languages may be made, approved and removed. */
  canManage: boolean;
  approved: boolean;
  /** Saved, locked, read only. */
  status: ReactNode;
  update: (fn: (d: Draft) => void) => void;
  onResolve: (flagId: string, resolved: boolean) => void;
  level: Level;
  onLevel: (level: Level) => void;
  target?: string;
  onTarget: (id: string) => void;
  basePath: string;
  busyPage: number | null;
  onRewrite: (page: number, mode: PageMode) => Promise<void>;
  /** The language the AI is working on. */
  translating: string | null;
  writingEnglish: boolean;
  onMake: (code: string) => Promise<void>;
  onApproveLanguage: (code: string) => Promise<void>;
  onRemoveLanguage: (code: string) => Promise<void>;
  onWriteEnglish: () => Promise<void>;
  onApproveLesson: () => Promise<void>;
  /** The student's phone beside the section. */
  phone: boolean;
  cover: Cover;
  className: string;
  title: string;
  label: string;
  /** The detailed editor of a section, and the full student preview. */
  tools: (section: ReviewSection) => ReactNode;
}) {
  const { draft, code, section, readOnly, canManage, update, level } = props;
  const own = draft.content.targetLanguage;
  const languages = useMemo(() => [own, ...(own === "en" ? [] : ["en"]), ...CHAPTER_LANGUAGES.filter((c) => c !== own && draft.translations?.[c])], [draft, own]);
  const issues = useMemo(() => new Map(languages.map((c) => [c, issuesIn(draft, c)])), [draft, languages]);
  const english = useMemo(() => englishLines(draft), [draft]);
  const mine = issues.get(code) ?? new Map();
  const [compare, setCompare] = useState(true);
  const [size, setSize] = useState(1.0625);
  const [query, setQuery] = useState("");
  const [at, setAt] = useState<At>({ card: 0, question: 0, page: 1, topic: 0 });
  // The parts of the audio lesson that are unfolded; until the teacher chooses, the first one.
  const [unfolded, setOpen] = useState<ReadonlySet<string> | null>(null);
  const open = unfolded ?? new Set(draft.lesson?.topics.slice(0, 1).map((x) => x.id));
  const [toolsFor, setToolsFor] = useState<SectionId | null>(null);
  const [error, setError] = useState<unknown>(null);
  const [sure, setSure] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const wanted = useRef<string | null>(null);
  const bar = useRef<HTMLDivElement>(null);

  // The columns stick below the language bar, which is taller when its buttons wrap.
  useEffect(() => {
    if (!bar.current || typeof ResizeObserver === "undefined") return;
    const watch = new ResizeObserver(() => root.current?.style.setProperty("--lang-h", `${bar.current?.offsetHeight ?? 76}px`));
    watch.observe(bar.current);
    return () => watch.disconnect();
  }, []);

  const sections = SECTION_IDS.filter((id) => id !== "pages" || !!draft.content.pages);
  const counts = countOf(draft);
  const names = Object.fromEntries(SECTION_IDS.map((id) => [id, t(INFO[id].name)])) as Record<SectionId, string>;
  const infos: SectionInfo[] = sections.map((id) => ({ id, name: names[id], count: counts[id], unit: INFO[id].unit }));
  const here = section === "overview" || section === "preview" ? null : section;
  // The detailed editors change the chapter as it is written; the audio lesson is written in English.
  const hasTools = !!here && (code === own || (here === "lesson" && code === "en"));
  const tools = hasTools && (toolsFor === here || (here === "lesson" && !draft.lesson));
  const busy = props.translating !== null || props.writingEnglish;

  const run = async (fn: () => Promise<void>) => { setError(null); try { await fn(); } catch (e) { setError(e); } };
  const go = (next: ReviewSection) => { setToolsFor(null); setError(null); setSure(false); props.onSection(next); window.scrollTo?.(0, 0); };
  const pick = (next: string) => { setError(null); setSure(false); if (next !== own) setToolsFor(null); props.onCode(next); };

  /** Opens the line a note, or a search result, is about. */
  function goto(lang: string, path: string) {
    const to = sectionOf(path);
    if (!to) return;
    setQuery("");
    setToolsFor(null);
    wanted.current = path;
    if (lang !== code) props.onCode(lang);
    if (to !== section) props.onSection(to);
    const [kind, id, where] = path.split("/");
    if (kind === "sentences" && (where === "standard" || where === "simple")) props.onLevel(where);
    if (to === "lesson") {
      const topic = draft.lesson?.topics.find((x) => x.id === id || [...x.lines, ...x.again].some((l) => l.id === id));
      if (topic) setOpen(new Set(open).add(topic.id));
    }
  }
  useEffect(() => {
    const path = wanted.current;
    const el = path ? root.current?.querySelector<HTMLElement>(`[data-path="${path}"]`) : null;
    if (!el) return;
    wanted.current = null;
    el.closest("details")?.setAttribute("open", "");
    el.scrollIntoView({ block: "center" });
    el.classList.add("flash");
    setTimeout(() => el.classList.remove("flash"), 1600);
    el.querySelector<HTMLElement>(".v")?.focus({ preventScroll: true });
  });

  /** The phone shows the item the teacher is looking at. */
  function follow(target: EventTarget) {
    const el = target as HTMLElement;
    const next: Partial<At> = {};
    for (const [data, key] of [["card", "card"], ["q", "question"], ["page", "page"], ["topic", "topic"]] as const) {
      const value = el.closest<HTMLElement>(`[data-${data}]`)?.dataset[data];
      if (value !== undefined) next[key] = Number(value);
    }
    if (Object.keys(next).length) setAt((a) => ({ ...a, ...next }));
  }

  function statusOf(c: string): { text: string; warn: boolean } {
    const n = issues.get(c)?.size ?? 0;
    if (c === own) return n ? { text: t("rvToCheckN", { n }), warn: true } : { text: props.approved ? t("rvApproved") : t("rvNotApproved"), warn: false };
    if (c === "en") return n ? { text: t("rvToCheckN", { n }), warn: true } : { text: englishState(draft).checked ? t("rvChecked") : t("rvNotChecked"), warn: false };
    if (props.translating === c) return { text: t("lgMaking"), warn: false };
    const state = translationState(draft, c);
    const make = state.missing.size + state.stale.size;
    if (make) return { text: t("rvToMakeN", { n: make }), warn: true };
    if (state.flagged.size) return { text: t("rvToCheckN", { n: state.flagged.size }), warn: true };
    return { text: state.checked ? t("rvApproved") : t("rvNotApproved"), warn: false };
  }

  const needle = query.trim().toLocaleLowerCase();
  const found = needle.length < 2 ? [] : [...english]
    .filter(([path, source]) => sectionOf(path) && (plainText(lineValue(draft, code, path)).toLocaleLowerCase().includes(needle) || source.toLocaleLowerCase().includes(needle)))
    .slice(0, 25);

  const review: Review = { draft, code, own, english, issues: mine, compare: compare && code !== "en" && own !== "en", readOnly, update };

  const rail = (id: SectionId, n?: number) => {
    const count = [...mine.keys()].filter((p) => sectionOf(p) === id).length;
    const sub = code === "en" ? undefined : APP_NAMES[code]?.[id];
    return (
      <button type="button" key={id} aria-current={section === id ? "true" : undefined} onClick={() => go(id)}>
        {n ? <span className="n" aria-hidden="true">{n}</span> : <Icon name={INFO[id].icon} size={17} />}
        <span className="name">{names[id]}{sub && <small lang={code}>{sub}</small>}</span>
        {count > 0 ? <span className="badge">{count}<span className="sr-only"> {t("rvToCheckHead")}</span></span>
          : counts[id] > 0 && <i className="ok-mark" aria-hidden="true"><Icon name="tick" size={15} /></i>}
      </button>
    );
  };

  /** What can be done with a whole language: have it made, approve it, take it away. */
  function strip(): ReactNode {
    if (code === "en" && own !== "en") {
      const state = englishState(draft);
      const left = state.missing.size + state.stale.size;
      return (
        <div className="rv-strip">
          <span>{left ? t("enCounts", { missing: state.missing.size, stale: state.stale.size }) : state.checked ? t("enReady") : t("enReadIt")}</span>
          {!readOnly && left > 0 && <button type="button" className="primary small" disabled={busy} onClick={() => void run(props.onWriteEnglish)}><Icon name="translate" size={15} /> {props.writingEnglish ? t("enMaking") : t("enMake")}</button>}
          <label title={state.missing.size ? t("enCheckBlocked") : undefined}>
            <input type="checkbox" checked={state.checked} disabled={readOnly || state.missing.size > 0 || !draft.english}
              onChange={(e) => update((d) => { if (!d.english) return; if (e.target.checked) d.english.checked = true; else delete d.english.checked; })} />
            {t("enCheck")}
          </label>
        </div>
      );
    }
    const lessonOwn = code === own && here === "lesson" && !!draft.lesson && (CHAPTER_LANGUAGES as readonly string[]).includes(own);
    if (code === own && !lessonOwn) return null;
    const state = translationState(draft, code);
    const make = state.missing.size + state.stale.size;
    const name = ownName(code);
    return (
      <div className="rv-strip">
        <span>
          {state.checked ? t("lgApprovedBy", { name: draft.translations?.[code]?.checkedBy ?? "" })
            : !state.source.size ? t("lgNothingYet")
            : make ? t("lgCounts", { missing: state.missing.size, stale: state.stale.size })
            : state.flagged.size ? t("lgFlagged", { n: state.flagged.size }) : t("lgReadIt", { name })}
        </span>
        {canManage && make > 0 && <button type="button" className="primary small" disabled={busy} onClick={() => void run(() => props.onMake(code))}><Icon name="translate" size={15} /> {props.translating === code ? t("lgMaking") : t("lgMake")}</button>}
        {canManage && !state.checked && state.source.size > 0 && <button type="button" className={make ? "small" : "primary small"} disabled={make > 0 || busy} onClick={() => void run(() => props.onApproveLanguage(code))}><Icon name="check" size={15} /> {t("lgApprove", { name })}</button>}
        {canManage && code !== own && (!sure ? <button type="button" className="small" onClick={() => setSure(true)}>{t("lgRemove", { name })}</button> : (
          <span className="rv-sure">
            <span role="note">{t("lgRemoveSure", { name })}</span>
            <button type="button" className="small danger" disabled={busy} onClick={() => void run(() => props.onRemoveLanguage(code))}>{t("lgRemove", { name })}</button>
            <button type="button" className="small" onClick={() => setSure(false)}>{t("lgKeep")}</button>
          </span>
        ))}
      </div>
    );
  }

  function head(): ReactNode {
    if (!here) return null;
    const n = [...mine.keys()].filter((p) => sectionOf(p) === here).length;
    const sub = code === "en" ? undefined : APP_NAMES[code]?.[here];
    const lessonDone = !!draft.lesson?.approvedBy && !openItems(draft.lesson).length;
    return (
      <div className="rv-head">
        <div>
          <h2>{names[here]}{sub && <span lang={code}>{sub}</span>}</h2>
          <p>{t(INFO[here].help)}</p>
        </div>
        {here === "text" && !tools && (
          <div className="rv-seg" role="group" aria-label={t("previewLevel")}>
            {(["standard", "simple"] as const).map((l) => <button type="button" key={l} aria-pressed={level === l} onClick={() => props.onLevel(l)}>{t(l === "standard" ? "levelStandard" : "levelSimple")}</button>)}
          </div>
        )}
        {here === "lesson" && !tools && draft.lesson && (code === own || code === "en") && (lessonDone
          ? <span className="chip ok">✓ {t("lsApproved")}</span>
          : !readOnly && <button type="button" className="primary small" disabled={openItems(draft.lesson).length > 0} onClick={() => void run(props.onApproveLesson)}><Icon name="check" size={15} /> {t("lsApprove")}</button>)}
        {hasTools && !(here === "lesson" && !draft.lesson) && (
          <button type="button" className="small" aria-pressed={tools} onClick={() => setToolsFor(tools ? null : here)}>
            <Icon name={tools ? "grid" : "tools"} size={15} /> {tools ? t("rvBack") : t(INFO[here].tools)}
          </button>
        )}
        <span className={n ? "chip warn" : "chip ok"}>{n ? t("rvToCheck", { n, name: languageLabel(code) }) : `✓ ${t("rvNothing")}`}</span>
      </div>
    );
  }

  function body(): ReactNode {
    if (section === "preview") return <><button type="button" className="small" onClick={() => go("overview")}><Icon name="arrow" size={15} className="fl-flip" /> {t("rvOverview")}</button>{props.tools("preview")}</>;
    if (section === "overview" || !here) {
      return <Overview sections={infos} languages={languages} issues={issues} approved={props.approved} onResolve={props.onResolve} onPreview={() => go("preview")}
        onOpen={(c, s) => { pick(c); go(s); }} onGoto={goto} />;
    }
    if (tools) return <div className="rv-tools">{props.tools(here)}</div>;
    switch (here) {
      case "text": return <ReadView level={level} target={props.target} onTarget={props.onTarget} onPage={(page) => setAt((a) => ({ ...a, page }))} />;
      case "mindmap": return <MapView />;
      case "flashcards": return <CardsView />;
      case "quiz": return <QuizView onQuestion={(question) => setAt((a) => ({ ...a, question }))} />;
      case "summary": return <SummaryView />;
      case "glossary": return <WordsView />;
      case "lesson": return <ListenView key={code} basePath={props.basePath} open={open}
        onToggle={(id, topic) => { setAt((a) => ({ ...a, topic })); const next = new Set(open); if (!next.delete(id)) next.add(id); setOpen(next); }} />;
      case "qa": return <AskView />;
      case "pages": return <PagesView busyPage={props.busyPage} onRewrite={props.onRewrite} />;
    }
  }

  const table = tools && here === "text";
  const phone = props.phone && !table && section !== "preview";
  return (
    <ReviewContext.Provider value={review}>
      <div className="fl-review" ref={root} style={{ "--read": `${size}rem` } as React.CSSProperties}>
        <div className="fl-langbar" ref={bar}>
          <div className="rv-langs" role="group" aria-label={t("lgTitle")}>
            {languages.map((c) => {
              const state = statusOf(c);
              return (
                <button type="button" key={c} className="rv-lang" aria-pressed={code === c} onClick={() => pick(c)}>
                  <b lang={c}>{ownName(c)}{c !== "en" && <small lang="en">{languageLabel(c)}</small>}</b>
                  <em className={state.warn ? "warn" : undefined}>{state.text}{c === own ? ` · ${t("rvClassLang")}` : ""}</em>
                </button>
              );
            })}
            {canManage && own !== "en" && CHAPTER_LANGUAGES.filter((c) => c !== own && !draft.translations?.[c]).map((c) => (
              <button type="button" key={c} className="rv-add" disabled={busy} title={t("lgAddHelp")} onClick={() => void run(async () => { await props.onMake(c); pick(c); })}>
                {props.translating === c ? t("lgMaking") : t("lgAdd", { name: ownName(c) })}
              </button>
            ))}
          </div>
          <div className="rv-controls">
            {code !== "en" && own !== "en" && <label className="rv-switch"><input type="checkbox" checked={compare} onChange={(e) => setCompare(e.target.checked)} />{t("rvEnglishUnder")}</label>}
            <span className="rv-size">
              <button type="button" aria-label={t("rvSmaller")} title={t("rvSmaller")} disabled={size <= 0.9375} onClick={() => setSize((s) => Math.max(0.9375, s - 0.0625))}>A−</button>
              <button type="button" aria-label={t("rvLarger")} title={t("rvLarger")} disabled={size >= 1.5} onClick={() => setSize((s) => Math.min(1.5, s + 0.0625))}>A+</button>
            </span>
            <span className="rv-search">
              <input type="search" aria-label={t("rvSearch")} placeholder={t("rvSearch")} value={query} onChange={(e) => setQuery(e.target.value)} onKeyDown={(e) => { if (e.key === "Escape") setQuery(""); }} />
              {needle.length >= 2 && (
                <ul className="rv-results">
                  {found.length === 0 && <li>{t("rvNotFound")}</li>}
                  {found.map(([path, source]) => (
                    <li key={path}>
                      <button type="button" onClick={() => goto(code, path)}>
                        <small>{names[sectionOf(path)!]}</small>
                        <span lang={code}>{plainText(lineValue(draft, code, path)) || source}</span>
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </span>
          </div>
          <div className="ch-save" role="status" aria-live="polite">{props.status}</div>
        </div>

        <div className={`fl-work${phone ? " with-phone" : ""}`}>
          <aside className="fl-rail">
            <nav aria-label={t("panelOutputs")}>
              <button type="button" aria-current={section === "overview" ? "true" : undefined} onClick={() => go("overview")}>
                <Icon name="grid" size={17} /><span className="name">{t("rvOverview")}</span>
              </button>
              <h4>{t("rvPath")}</h4>
              {PATH.map((id, i) => rail(id, i + 1))}
              <h4>{t("rvMoreWays")}</h4>
              {sections.filter((id) => !PATH.includes(id)).map((id) => <Fragment key={id}>{rail(id)}</Fragment>)}
            </nav>
          </aside>
          <section className={`fl-main${table ? " table" : ""}`} aria-label={props.label} tabIndex={0} onFocus={(e) => follow(e.target)} onClick={(e) => follow(e.target)}>
            {head()}
            {section !== "preview" && section !== "overview" && strip()}
            {section === "overview" && code !== own && strip()}
            <ErrorAlert error={error} />
            {body()}
          </section>
          {phone && <Phone section={here ?? "home"} level={level} at={at} onStep={(change) => setAt((a) => ({ ...a, ...change }))} onSection={go}
            cover={props.cover} className={props.className} title={props.title} names={names} />}
        </div>
      </div>
    </ReviewContext.Provider>
  );
}
