/**
 * The Read tab: the chapter and nothing else. Tapping a sentence shows what can be done with it; reading options, listening
 * and the chapter menu are in the top bar; the bar at the bottom moves page by page, or part by part in a chapter that has no
 * book pages. Sound never starts on its own.
 */
import { Fragment, useEffect, useMemo, useRef, useState } from "react";
import { Share } from "@capacitor/share";
import { useAudio } from "../audio/AudioProvider";
import { buildQueue } from "../audio/queue";
import { db, getFileBytes, getProgress, updateProfile, updateProgress } from "../db/db";
import { t } from "../i18n";
import { isNativeApp } from "../lib/biometric";
import { formatBytes } from "../lib/crypto";
import { paragraphsRead } from "../lib/progress";
import { shortId } from "../lib/shortId";
import type { Equation, Figure, Paragraph, ReadingLevel } from "../lib/types";
import { useApp } from "../state/app";
import { useChapter } from "../state/chapter";
import { useSizeClass } from "../state/hooks";
import { chapterPath, goBack, navigate, openedFrom, openTab, parseHash } from "../state/router";
import { isAudioClip } from "../sync/install";
import { recordEvent, syncNow } from "../sync/outbox";
import { chapterPlace } from "../lib/library";
import { AboutChapter } from "./ChapterAbout";
import { closeSheet, Dialog } from "./Dialog";
import { Icon } from "./Icon";
import { Markup, SourceTerms } from "./Markup";
import { PageGrid, PageHead } from "./pages";
import { LanguagePicker } from "./LanguagePicker";
import { Choice, Pick, Row, Toggle } from "./Rows";
import { languageName } from "../lib/chapterLanguage";

const LEVELS: ReadingLevel[] = ["source", "standard", "simple"];
/** Where the teacher added English, "source" is chosen with the language button instead. */
const TWO_LEVELS: ReadingLevel[] = ["standard", "simple"];
const REASONS = ["confusing", "wrong_word", "wrong_audio", "other"] as const;
type Reason = (typeof REASONS)[number];
type Sentence = Paragraph["sentences"][number];
const DWELL_MS = 1200;
/** Longest quote put in front of a question (a question may be 500 characters). */
const QUOTE_MAX = 440;
/** The top bar covers about this much of the screen when it is shown. */
const BAR_PX = 72;

const plain = (s: string) => s.replace(/\[\[[^\]|]*\|?([^\]]*)\]\]/g, "$1").trim();

/** MathML from the pack is teacher-approved, but we still drop scripts and event handlers. */
export function safeMathml(src: string): string {
  if (!/^\s*<math[\s>]/.test(src) || typeof DOMParser === "undefined") return "";
  const doc = new DOMParser().parseFromString(src, "text/html");
  doc.querySelectorAll("script, iframe, object, embed, foreignObject").forEach((n) => n.remove());
  doc.querySelectorAll("*").forEach((n) => {
    for (const a of [...n.attributes]) if (/^on/i.test(a.name) || /javascript:/i.test(a.value)) n.removeAttribute(a.name);
  });
  return doc.body.innerHTML;
}

function EquationBlock({ eq, lang }: { eq: Equation; lang: string }) {
  const html = useMemo(() => (eq.mathml ? safeMathml(eq.mathml) : ""), [eq.mathml]);
  const spoken = eq.spoken.join(" ");
  return (
    <figure className="equation">
      <div role="img" aria-label={spoken} className="equation-visual" tabIndex={0}>
        {/* The LaTeX source is only for packs with no MathML: students should not see code under the equation. */}
        {html ? (
          <span dangerouslySetInnerHTML={{ __html: html }} />
        ) : (
          <code className="latex" aria-hidden="true">
            {eq.latex}
          </code>
        )}
      </div>
      <details>
        <summary>{t("equation.steps")}</summary>
        <ol lang={lang}>
          {eq.spoken.map((s, i) => (
            <li key={i}>{s}</li>
          ))}
        </ol>
      </details>
    </figure>
  );
}

function FigureBlock({ fig, lang, chapterId, version, original }: { fig: Figure; lang: string; chapterId: string; version: number; original?: { label: string; open: () => void } }) {
  const [src, setSrc] = useState<string | undefined>();
  useEffect(() => {
    let url: string | undefined;
    void getFileBytes(chapterId, version, fig.file).then((bytes) => {
      if (!bytes) return;
      const type = fig.file.endsWith(".svg") ? "image/svg+xml" : fig.file.endsWith(".png") ? "image/png" : "image/jpeg";
      url = URL.createObjectURL(new Blob([bytes], { type }));
      setSrc(url);
    });
    return () => {
      if (url) URL.revokeObjectURL(url);
    };
  }, [chapterId, version, fig.file]);
  return (
    <figure className="figure">
      {!src ? <div className="skeleton" aria-hidden="true" /> : original ? (
        // Tapping a picture shows it where it is printed in the book.
        <button type="button" className="figure-open" onClick={original.open} title={t("page.picture", { p: original.label })}>
          <img src={src} alt={fig.alt} lang={lang} loading="lazy" width={240} height={160} />
          <span className="sr-only">{t("page.picture", { p: original.label })}</span>
        </button>
      ) : <img src={src} alt={fig.alt} lang={lang} loading="lazy" width={240} height={160} />}
      <details>
        <summary>{t("figure.describe")}</summary>
        <p lang={lang}>{fig.longDescription}</p>
      </details>
    </figure>
  );
}

/** The second version of a sentence, with the words that are not in the first one marked. */
function Changed({ from, to }: { from: string; to: string }) {
  const had = new Set(from.toLowerCase().split(/\s+/));
  return (
    <>
      {to.split(/(\s+)/).map((w, i) => (w.trim() && !had.has(w.toLowerCase()) ? <mark key={i} className="changed">{w}</mark> : w))}
    </>
  );
}

interface ParagraphProps {
  p: Paragraph;
  n: number;
  level: ReadingLevel;
  compare: ReadingLevel | null;
  ladder: number;
  selected: string | null;
  here: boolean;
  /** The chapter's own title: it stands at the top of the page. */
  title?: boolean;
  onSelect: (sentenceId: string | null) => void;
}

function ParagraphView({ p, n, level, compare, ladder, selected, here, title, onSelect }: ParagraphProps) {
  const { data, highlight, openTool } = useChapter();
  const audio = useAudio();
  const page = data.content.pages?.find((x) => x.n === p.page);
  const lang = data.content.targetLanguage;
  const seen = new Set<string>();
  const shownLevel: ReadingLevel = ladder === 3 ? "source" : level;
  const textLang = (l: ReadingLevel) => (l === "source" ? "en" : lang);
  const text = (s: Sentence, l: ReadingLevel) => (l === "source" ? s.source : plain(s[l]));
  const verified = p.sentences.every((s) => s.status === "verified");
  const eq = p.equationId ? data.content.equations?.find((e) => e.id === p.equationId) : undefined;
  const fig = p.figureId ? data.content.figures?.find((f) => f.id === p.figureId) : undefined;
  const Tag = title ? "h1" : p.kind === "heading" ? (`h${Math.min(4, (p.headingLevel ?? 1) + 1)}` as "h2") : "p";

  const renderSentence = (s: Sentence) => (
    <span
      key={s.id + shownLevel}
      className="sentence"
      data-sentence={s.id}
      data-current={audio.current?.sentenceId === s.id ? "true" : undefined}
      data-selected={selected === s.id ? "true" : undefined}
      lang={textLang(shownLevel)}
      onClick={(ev) => {
        if ((ev.target as HTMLElement).closest("button")) return;
        onSelect(selected === s.id ? null : s.id);
      }}
    >
      {shownLevel === "source" ? (ladder === 3 ? <SourceTerms text={s.source} /> : s.source) : <Markup text={s[shownLevel]} lang={lang} ladder={ladder} seen={seen} />}{" "}
    </span>
  );

  return (
    <article
      id={`para-${p.id}`}
      className={`para para-${p.kind}`}
      data-paragraph={p.id}
      data-highlight={highlight === p.id ? "true" : undefined}
      data-here={here ? "true" : undefined}
      tabIndex={-1}
      aria-label={t("para.label", { id: shortId(p.id) })}
    >
      {/* For a keyboard or a screen reader: the same bar that tapping a sentence opens. */}
      <button type="button" className="para-key" onClick={() => onSelect(p.sentences[0].id)}>
        {t("read.options_part", { n })}
      </button>
      {compare ? (
        <div className="compare">
          {p.sentences.map((s) => (
            <div key={s.id} className="compare-row">
              <div>
                <span className="level-tag">{t(`level.${shownLevel}`)}</span>
                {renderSentence(s)}
              </div>
              <div lang={textLang(compare)}>
                <span className="level-tag">{t(`level.${compare}`)}</span>
                <Changed from={text(s, shownLevel)} to={text(s, compare)} />
              </div>
            </div>
          ))}
        </div>
      ) : (
        <Tag className={title ? "read-title" : p.kind === "heading" ? "para-heading" : undefined}>{p.sentences.map(renderSentence)}</Tag>
      )}
      {eq && <EquationBlock eq={eq} lang={lang} />}
      {fig && <FigureBlock fig={fig} lang={lang} chapterId={data.pack.chapterId} version={data.pack.version} original={page && { label: page.label, open: () => openTool("pages", { pg: String(page.n) }) }} />}
      {/* Checked paragraphs are the normal case and are said once beside the title; only an unchecked one is marked here. */}
      {!verified && (
        <p className="verified-mark">
          <Icon name="help" size={14} />
          {t("para.unverified")}
        </p>
      )}
    </article>
  );
}

/** Where a link into the text was followed from, so there is one button back to it. */
function cameFromName(): string | null {
  const from = openedFrom();
  if (!from) return null;
  const route = parseHash(from);
  if (route.name !== "chapter") return null;
  if (route.tool === "quiz" || route.tool === "cards" || route.tool === "map") return t(`step.${route.tool}`);
  if (route.tool === "summary") return t("tile.summary");
  return route.tab === "ask" ? t("tab.ask") : null;
}

export function Reader() {
  const { data, level, setLevel, setLanguage, openTool, askAbout, tab, highlight } = useChapter();
  const app = useApp();
  const audio = useAudio();
  const compact = useSizeClass() === "compact";
  const listRef = useRef<HTMLDivElement>(null);
  const prefs = app.profile.prefs;
  const lang = data.content.targetLanguage;
  // "English help" is for reading in the class language.
  const ladder = lang === "en" ? 0 : prefs.ladder;
  const levels = data.hasEnglish ? TWO_LEVELS : LEVELS;
  const bilingual = data.classLanguage !== "en";
  const chapterId = data.pack.chapterId;
  const paragraphs = data.content.paragraphs;
  const set = (more: Partial<typeof prefs>) => void updateProfile({ prefs: { ...prefs, ...more } });
  const [picked, setCompare] = useState<ReadingLevel | null>(null);
  const compare = picked && picked !== level && levels.includes(picked) ? picked : null;
  const [selected, setSelected] = useState<string | null>(null);
  const [panel, setPanel] = useState<"aa" | "menu" | "report" | "more" | "about" | "pages" | "language" | null>(null);
  /** A report waiting for the learner's yes, because sharing is off. */
  const [asking, setAsking] = useState<Reason | null>(null);
  /** The paragraph at the top of the screen, and the book page (or else the part) the bar at the bottom is about. */
  const [part, setPart] = useState(0);
  const [unit, setUnit] = useState(0);
  const [away, setAway] = useState(false);
  const [wandered, setWandered] = useState(false);
  const [returnTo, setReturnTo] = useState<string | null>(null);
  const held = useRef(0);

  const sentence = paragraphs.flatMap((p) => p.sentences.map((s) => ({ s, p }))).find((x) => x.s.id === selected);
  const visible = () => !!listRef.current?.offsetParent;

  useEffect(() => setSelected(null), [tab, level, data.language]);
  useEffect(() => setReturnTo(highlight ? cameFromName() : null), [highlight]);

  useEffect(() => {
    let timer: number | undefined;
    // A paragraph counts as read once it has stayed on the screen, so scrolling past does not.
    const dwell = new Map<string, number>();
    const ids = paragraphs.map((p) => p.id);
    const read = (id: string) =>
      void updateProgress(chapterId, (p) => {
        p.seen = [...paragraphsRead(p, ids).add(id)];
      });
    const io = new IntersectionObserver(
      (entries) => {
        const top = entries.filter((e) => e.intersectionRatio >= 0.6).sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top)[0];
        const first = (top?.target as HTMLElement | undefined)?.dataset.paragraph;
        if (first) {
          window.clearTimeout(timer);
          timer = window.setTimeout(() => void updateProgress(chapterId, (p) => {
            p.seen = [...paragraphsRead(p, ids)];
            p.lastParagraph = first;
          }), 600);
        }
        for (const e of entries) {
          const id = (e.target as HTMLElement).dataset.paragraph;
          if (!id) continue;
          // Most of it is visible, or it is taller than the screen and fills a good part of it.
          const shown = e.intersectionRatio >= 0.6 || e.intersectionRect.height >= window.innerHeight * 0.4;
          if (shown && !dwell.has(id)) dwell.set(id, window.setTimeout(() => read(id), DWELL_MS));
          else if (!shown) {
            window.clearTimeout(dwell.get(id));
            dwell.delete(id);
          }
        }
      },
      { threshold: [0, 0.2, 0.4, 0.6, 1] },
    );
    listRef.current?.querySelectorAll("[data-paragraph]").forEach((el) => io.observe(el));
    return () => {
      window.clearTimeout(timer);
      dwell.forEach((id) => window.clearTimeout(id));
      io.disconnect();
    };
  }, [chapterId, level, compare, paragraphs]);

  const restored = useRef<string | null>(null);
  useEffect(() => {
    if (restored.current === chapterId || !visible()) return;
    restored.current = chapterId;
    if (highlight) return; // a link to a paragraph wins
    void getProgress(chapterId).then((p) => {
      if (p.lastParagraph && p.lastParagraph !== paragraphs[0]?.id) {
        document.getElementById(`para-${p.lastParagraph}`)?.scrollIntoView({ block: "start", behavior: "auto" });
      }
    });
  }, [chapterId, tab, highlight, paragraphs]);

  // Which part is at the top, and whether the top bar is in the way. The page scrolls on a phone, the pane on a wide screen.
  useEffect(() => {
    let last = 0;
    const on = (ev: Event) => {
      if (!visible()) return;
      const pane = listRef.current!.closest<HTMLElement>(".panel");
      if (ev.target !== document && ev.target !== pane) return;
      const box = ev.target === document ? document.documentElement : pane!;
      const y = box.scrollTop;
      if (y - last > 6 && y > 80) setAway(true);
      else if (last - y > 6 || y <= 80) setAway(false);
      last = y;
      if (Date.now() < held.current) return;
      const all = [...listRef.current!.querySelectorAll<HTMLElement>("[data-paragraph]")];
      const atEnd = y > 0 && box.scrollHeight - box.clientHeight - y < 4;
      const top = (ev.target === document ? 0 : box.getBoundingClientRect().top) + BAR_PX;
      const at = atEnd ? all.length - 1 : all.findIndex((el) => el.getBoundingClientRect().bottom > top);
      if (at >= 0) setPart(at);
      const heads = [...listRef.current!.querySelectorAll<HTMLElement>("[data-page]")];
      if (heads.length) setUnit(atEnd ? heads.length - 1 : Math.max(0, heads.findLastIndex((el) => el.getBoundingClientRect().top <= top + 64)));
    };
    document.addEventListener("scroll", on, { capture: true, passive: true });
    return () => document.removeEventListener("scroll", on, { capture: true });
  }, []);

  // Follow the voice, until the learner scrolls somewhere else.
  const spoken = audio.current?.sentenceId;
  useEffect(() => {
    if (!audio.playing) return setWandered(false);
    const wander = () => setWandered(true);
    document.addEventListener("wheel", wander, { passive: true });
    document.addEventListener("touchmove", wander, { passive: true });
    return () => {
      document.removeEventListener("wheel", wander);
      document.removeEventListener("touchmove", wander);
    };
  }, [audio.playing]);
  const showSpoken = () => {
    const el = spoken ? listRef.current?.querySelector<HTMLElement>(`[data-sentence="${spoken}"]`) : null;
    if (!el) return;
    const r = el.getBoundingClientRect();
    if (r.top < BAR_PX || r.bottom > window.innerHeight - 220) el.scrollIntoView({ block: "center", behavior: "auto" });
  };
  useEffect(() => {
    if (audio.follow && !wandered && visible()) showSpoken();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [spoken, audio.follow, wandered, tab]);

  const pages = data.content.pages;
  const units = pages?.length ?? paragraphs.length;
  const at = pages ? unit : part;
  const goTo = (i: number) => {
    held.current = Date.now() + 800;
    setSelected(null);
    if (i >= units) {
      // "Finish" is the learner saying the chapter is read.
      void updateProgress(chapterId, (p) => {
        p.seen = paragraphs.map((x) => x.id);
      });
      listRef.current?.querySelector("[data-end]")?.scrollIntoView({ block: "center" });
      return;
    }
    const next = Math.max(0, i);
    setUnit(next);
    const first = pages ? paragraphs.findIndex((p) => p.page === pages[next].n) : next;
    if (first >= 0) setPart(first);
    const el = pages ? listRef.current?.querySelector(`[data-page="${pages[next].n}"]`) : document.getElementById(`para-${paragraphs[next].id}`);
    el?.scrollIntoView({ block: "start" });
  };
  const toStart = () => {
    goTo(0);
    window.requestAnimationFrame(() => listRef.current?.querySelector(".read-head")?.scrollIntoView({ block: "end" }));
  };

  const choose = async (l: ReadingLevel) => {
    const here = paragraphs[part]?.id;
    setLevel(l);
    if (compare === l) setCompare(null);
    await updateProfile({ prefs: { ...prefs, level: l } });
    // The same part stays in view although the text above it changed length.
    if (here && part > 0) window.requestAnimationFrame(() => document.getElementById(`para-${here}`)?.scrollIntoView({ block: "start" }));
  };

  const listenFrom = (paragraphId: string, sentenceId?: string) => {
    const queue = buildQueue(data, level, paragraphId);
    const start = sentenceId ? Math.max(0, queue.findIndex((q) => q.sentenceId === sentenceId)) : 0;
    setWandered(false);
    audio.play(queue, start);
    if (level === "source") app.say(t("audio.source_note"));
  };
  const playAll = () => {
    if (audio.active) audio.toggle();
    else if (paragraphs.length) listenFrom(paragraphs[part]?.id ?? paragraphs[0].id);
  };

  /** The tapped sentence as a quote, cut at a word if it is very long. */
  const quoted = (): string => {
    if (!sentence) return "";
    const out = plain(sentence.s[level === "source" ? "standard" : level]);
    return out.length > QUOTE_MAX ? `${out.slice(0, out.lastIndexOf(" ", QUOTE_MAX))} …` : out;
  };

  const sendFlag = async (reason: Reason, sentenceId: string, consented = false) => {
    const sent = await recordEvent("sentence_flagged", { sentenceId, reason }, { classCode: data.classCode, chapterId, chapterVersion: data.pack.version }, { consented });
    if (sent) {
      // The teacher chat says what was marked, so the learner can see it was passed on.
      const paragraphId = data.content.paragraphs.find((p) => p.sentences.some((s) => s.id === sentenceId))?.id;
      await db.questions.put({ id: sent.eventId, chapterId, paragraphIds: paragraphId ? [paragraphId] : undefined, text: "", note: reason, status: "waiting", createdAt: sent.occurredAt });
    }
    app.say(t(sent ? "flag.thanks" : "flag.not_sent"));
    void syncNow(data.classCode);
  };
  const reported = useRef("");
  const flag = (reason: Reason) => {
    reported.current = sentence?.s.id ?? "";
    closeSheet(() => setPanel(null));
    setSelected(null);
    if (!reported.current) return;
    if (data.classCode === "imported") app.say(t("flag.no_class"));
    else if (!app.profile.shareProgress) setAsking(reason);
    else void sendFlag(reason, reported.current);
  };

  // The Android app's own address is not a web address, so there the words are shared instead of a link.
  const native = isNativeApp();
  const share = () => {
    const words = `“${quoted()}”\n— ${data.content.title.target}`;
    const url = `${location.href.split("#")[0]}#/chapter/${chapterId}/read?p=${sentence?.p.id ?? ""}`;
    closeSheet(() => setPanel(null));
    setSelected(null);
    if (native) void Share.share({ text: words }).catch(() => undefined);
    else void navigator.clipboard?.writeText(url).then(() => app.say(t("para.link_copied")), () => app.say(url));
  };
  const copyText = () => {
    const words = quoted();
    closeSheet(() => setPanel(null));
    setSelected(null);
    void navigator.clipboard?.writeText(words).then(() => app.say(t("read.copied")), () => app.say(words));
  };

  const audioBytes = data.pack.manifest.files.filter((f) => isAudioClip(f.path)).reduce((n, f) => n + f.bytes, 0);
  const allChecked = paragraphs.every((p) => p.sentences.every((s) => s.status === "verified"));
  const last = at >= units - 1;
  const openPage = (n: number) => openTool("pages", { pg: String(n) });
  const sentencePage = pages?.find((x) => x.n === sentence?.p.page);
  /** The pages that start before this paragraph: its own, and any with no text in between. */
  const pagesBefore = (i: number) => {
    const from = i === 0 ? 0 : paragraphs[i - 1].page ?? 0;
    const to = paragraphs[i]?.page ?? Infinity;
    return (pages ?? []).filter((x) => x.n > from && x.n <= to);
  };
  /** A page named after the heading that follows it does not say it twice. */
  const repeats = (i: number, title: string) => paragraphs[i]?.kind === "heading" && plain(paragraphs[i].sentences.map((s) => s.standard).join(" ")) === plain(title);
  const heads = (i: number) => pagesBefore(i).map((x) => <PageHead key={x.n} page={x} hideTitle={repeats(i, x.title)} onOriginal={() => openPage(x.n)} />);

  const row = app.classes.find((c) => c.classCode === data.classCode && c.index.chapters.some((x) => x.chapterId === chapterId));
  const title = data.content.title.target;
  /** Many chapters start with their own title: it is the heading of the page, and is not said twice. */
  const titled = paragraphs[0]?.kind === "heading" && plain(paragraphs[0].sentences.map((s) => s.standard).join(" ")) === plain(title);
  const view = (p: Paragraph, i: number) => <ParagraphView p={p} n={i + 1} level={level} compare={compare} ladder={ladder} selected={selected} here={i === part} title={i === 0 && titled} onSelect={setSelected} />;
  const atText = t(pages ? "read.page" : "read.part", { n: Math.min(at + 1, units), total: units });
  const meter = (
    <>
      <span>{atText}</span>
      <span className="bar" aria-hidden="true"><span style={{ width: `${units ? ((at + 1) / units) * 100 : 0}%` }} /></span>
    </>
  );
  /** A sentence of the chapter, to see the reading options at work while their panel covers the text. */
  const sample = panel === "aa" ? paragraphs.find((p) => p.kind === "text")?.sentences[0] : undefined;
  /** The level shown beside the current one by "two versions together". */
  const other = levels.find((l) => l !== level && l !== "source") ?? levels.find((l) => l !== level);

  return (
    <div className="reader" data-focus={prefs.focusRead ? "on" : undefined}>
      <div className={`reader-chrome${away ? " away" : ""}`}>
        <div className="reader-bar">
          {compact && (
            <button type="button" className="icon-btn ghost" onClick={() => (selected ? setSelected(null) : goBack())} aria-label={t("common.back")}>
              <Icon name="back" />
            </button>
          )}
          <p className="reader-name" lang={lang}>{title}</p>
          {compact && !app.online && <span className="net off" role="status">{t("net.offline")}</span>}
          <button type="button" className="icon-btn ghost aa-btn" onClick={() => setPanel("aa")} aria-label={t("read.options")}>
            <span aria-hidden="true">Aa</span>
          </button>
          <button type="button" className="icon-btn ghost" onClick={playAll} aria-label={audio.playing ? t("player.pause") : t("reader.listen_all")}>
            <Icon name={audio.playing ? "pause" : "play"} />
          </button>
          <button type="button" className="icon-btn ghost" onClick={() => setPanel("menu")} aria-label={t("read.more")}>
            <Icon name="more" />
          </button>
        </div>
      </div>

      <div ref={listRef} className="paras">
        <header className="read-head">
          {row && <p>{t("progress.place", { subject: row.index.subject, n: chapterPlace(row.index, chapterId).number })}</p>}
          {titled ? view(paragraphs[0], 0) : <h1 className="read-title" lang={lang}>{title}</h1>}
          {allChecked && <p className="read-checked"><Icon name="check" size={18} /> {row?.index.teacherName ? t("read.checked_by", { name: row.index.teacherName }) : t("para.verified")}</p>}
          <div className="level-row">
            {bilingual && (
              <button type="button" className="btn tonal lang-chip" aria-haspopup="dialog" aria-label={t("language.button", { name: languageName(lang) })} onClick={() => setPanel("language")}>
                <span lang={lang}>{languageName(lang)}</span><Icon name="down" size={18} />
              </button>
            )}
            <div role="group" aria-label={t("level.label")} className="seg levels">
              {levels.map((l) => (
                <button key={l} type="button" aria-pressed={level === l} className="seg-btn" onClick={() => void choose(l)}>{t(`level.${l}`)}</button>
              ))}
            </div>
          </div>
          {level === "source" && <p className="muted small">{t("audio.source_note")}</p>}
        </header>
        {paragraphs.map((p, i) => (
          <Fragment key={p.id}>
            {heads(i)}
            {!(titled && i === 0) && view(p, i)}
          </Fragment>
        ))}
        {heads(paragraphs.length)}
        <div className="card read-end" data-end>
          <span className="read-tick" aria-hidden="true"><Icon name="check" size={40} /></span>
          <p className="read-end-title">{t("read.finished")}</p>
          {data.study.flashcards.length > 0 && (
            <>
              <p className="muted">{t("read.finished_sub", { n: data.study.flashcards.length })}</p>
              <button type="button" className="btn" onClick={() => openTool("cards")}>{t("read.start_cards")}</button>
            </>
          )}
          <button type="button" className="link-btn" onClick={() => openTab(chapterId, "learn")}>{t("read.choose")}</button>
        </div>
      </div>

      <div className="read-foot">
        {wandered && audio.playing && (
          <button type="button" className="btn tonal foot-pill" onClick={() => { setWandered(false); showSpoken(); }}>
            {t("read.back_sentence")}
          </button>
        )}
        {returnTo && (
          <div className="foot-row">
            <button type="button" className="btn tonal foot-pill" onClick={() => history.back()}>
              <Icon name="back" size={18} /> {t("read.back_to", { name: returnTo })}
            </button>
            <button type="button" className="icon-btn ghost" onClick={() => setReturnTo(null)} aria-label={t("common.close")}>
              <Icon name="close" size={18} />
            </button>
          </div>
        )}
        {sentence ? (
          <div className="actionbar" role="group" aria-label={t("read.actions")}>
            <button type="button" onClick={() => { listenFrom(sentence.p.id, sentence.s.id); setSelected(null); }}>
              <Icon name="play" />{t("read.listen")}
            </button>
            <button type="button" onClick={() => { askAbout(quoted()); setSelected(null); }}>
              <Icon name="ask" />{t("read.ask")}
            </button>
            {sentencePage && (
              <button type="button" onClick={() => openPage(sentencePage.n)} aria-label={t("page.original_n", { p: sentencePage.label })}>
                <Icon name="file" />{t("page.button")}
              </button>
            )}
            <button type="button" onClick={() => setPanel("report")}>
              <Icon name="help" />{t("read.report")}
            </button>
            <button type="button" onClick={() => setPanel("more")}>
              <Icon name="more" />{t("read.sentence_more")}
            </button>
            <button type="button" className="actionbar-close" onClick={() => setSelected(null)} aria-label={t("common.close")}>
              <Icon name="close" />
            </button>
          </div>
        ) : (
          <div className="partbar">
            <button type="button" className="btn" disabled={at === 0} onClick={() => goTo(at - 1)} aria-label={t(pages ? "page.prev" : "read.prev_part")}>
              <Icon name="chevron-left" size={18} /> {t("read.prev")}
            </button>
            {pages ? (
              <button type="button" className="partbar-at" aria-haspopup="dialog" onClick={() => setPanel("pages")} aria-label={`${atText}. ${t("page.go")}`}>{meter}</button>
            ) : <div className="partbar-at">{meter}</div>}
            <button type="button" className="btn" onClick={() => goTo(at + 1)} aria-label={t(last ? "read.finish" : pages ? "page.next" : "read.next_part")}>
              {t(last ? "read.finish" : "read.next")} <Icon name="chevron-right" size={18} />
            </button>
          </div>
        )}
      </div>

      {panel === "aa" && (
        <Dialog sheet title={t("read.options")} onClose={() => setPanel(null)}>
          <Choice title={t("settings.text_size")} value={prefs.textSize} options={([0, 1, 2, 3] as const).map((v) => [v, ["A-", "A", "A+", "A++"][v], t(`settings.size.${v}`)])} onChange={(textSize) => set({ textSize })} />
          <Choice title={t("settings.line_spacing")} value={prefs.lineSpacing ?? 1} options={([0, 1, 2] as const).map((v) => [v, t(`settings.line.${v}`)])} onChange={(lineSpacing) => set({ lineSpacing })} />
          {sample && <p className="quote paras" lang={level === "source" ? "en" : lang}>{level === "source" ? sample.source : plain(sample[level])}</p>}
          <div className="list">
            <Toggle title={t("read.focus")} sub={t("read.focus_help")} on={!!prefs.focusRead} onChange={(focusRead) => set({ focusRead })} />
            {other && <Toggle title={t("compare.together")} sub={t("compare.together_help")} on={!!compare} onChange={(v) => setCompare(v ? other : null)} />}
            {bilingual && <Row title={t("language.title")} sub={languageName(lang)} onClick={() => setPanel("language")} end={<Icon name="chevron-right" />} />}
            {lang !== "en" && <Pick title={t("tile.ladder")} value={prefs.ladder} options={([0, 1, 2, 3] as const).map((l) => [l, l ? t("ladder.l", { n: l }) : t("ladder.off")])} onChange={(l) => set({ ladder: l })} />}
            <Toggle title={t("settings.contrast")} on={prefs.highContrast} onChange={(highContrast) => set({ highContrast })} />
            <Toggle title={t("settings.calm")} sub={t("settings.calm_help")} on={!!prefs.calm} onChange={(calm) => set({ calm })} />
          </div>
        </Dialog>
      )}
      {panel === "menu" && (
        <Dialog sheet title={t("tab.chapter")} onClose={() => setPanel(null)}>
          <div className="list">
            {pages && <Row icon="file" tone={6} title={t("tile.pages")} sub={t("tile.pages.desc", { n: pages.length })} onClick={() => { setPanel(null); navigate(chapterPath(chapterId, "pages", { pg: String(pages[unit]?.n ?? 1) }), { replace: !!history.state?.sheet }); }} />}
            <Row icon="arrow" title={t("reader.to_top")} onClick={() => closeSheet(() => setPanel(null), toStart)} />
            {!data.pack.audioReady && audioBytes > 0 && (
              <Row icon="download" tone={2} title={t("menu.audio_get")} sub={app.online ? formatBytes(audioBytes) : t("install.need_online")} disabled={!app.online} onClick={() => { closeSheet(() => setPanel(null)); void app.downloadAudio(chapterId); }} />
            )}
            <Row icon="info" tone={4} title={t("chapter.about")} onClick={() => setPanel("about")} />
          </div>
        </Dialog>
      )}
      {panel === "about" && <AboutChapter onClose={() => setPanel(null)} />}
      {panel === "language" && (
        <LanguagePicker current={data.language} classLanguage={data.classLanguage} english={data.hasEnglish} onPick={setLanguage} onClose={() => setPanel(null)} />
      )}
      {panel === "pages" && (
        <PageGrid
          current={pages?.[unit]?.n}
          onClose={() => setPanel(null)}
          onPick={(n) => {
            closeSheet(() => setPanel(null), () => goTo(pages!.findIndex((x) => x.n === n)));
          }}
        />
      )}
      {panel === "report" && (
        <Dialog sheet title={t("read.report_title")} onClose={() => setPanel(null)}>
          <div className="list">
            {REASONS.map((r) => <Row key={r} title={t(`flag.${r}`)} end={<Icon name="chevron-right" />} onClick={() => flag(r)} />)}
          </div>
          <p className="muted small">{t(app.profile.shareProgress ? "read.report_on" : "read.report_off")}</p>
        </Dialog>
      )}
      {panel === "more" && (
        <Dialog sheet title={t("read.sentence_more")} onClose={() => setPanel(null)}>
          <div className="list">
            <Row icon="share" tone={2} title={t(native ? "read.share_sentence" : "para.copy_link")} onClick={share} />
            <Row icon="copy" title={t("read.copy_text")} onClick={copyText} />
          </div>
        </Dialog>
      )}
      {asking && (
        <Dialog title={t("flag.send_title")} onClose={() => setAsking(null)}>
          <p>{t("flag.send_body")}</p>
          <div className="dialog-actions">
            <button type="button" className="btn" onClick={() => { setAsking(null); void sendFlag(asking, reported.current, true); }}>{t("flag.send_yes")}</button>
            <button type="button" className="btn ghost" onClick={() => { setAsking(null); app.say(t("flag.not_sent")); }}>{t("consent.cancel")}</button>
          </div>
        </Dialog>
      )}
    </div>
  );
}
