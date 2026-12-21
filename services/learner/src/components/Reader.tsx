import { Icon } from "./Icon";
import { useEffect, useMemo, useRef, useState } from "react";
import { useAudio } from "../audio/AudioProvider";
import { buildQueue } from "../audio/queue";
import { getFileBytes, getProgress, updateProfile, updateProgress } from "../db/db";
import { t } from "../i18n";
import { shortId } from "../lib/shortId";
import type { Equation, Figure, Paragraph, ReadingLevel } from "../lib/types";
import { recordEvent, syncNow } from "../sync/outbox";
import { useApp } from "../state/app";
import { useChapter } from "../state/chapter";
import { Markup, SourceTerms } from "./Markup";

const LEVELS: ReadingLevel[] = ["source", "standard", "simple"];
const REASONS = ["confusing", "wrong_word", "wrong_audio", "other"] as const;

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
      <div role="img" aria-label={spoken} className="equation-visual">
        {html ? <span dangerouslySetInnerHTML={{ __html: html }} /> : null}
        <code className="latex" aria-hidden="true">
          {eq.latex}
        </code>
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

function FigureBlock({ fig, lang, chapterId, version }: { fig: Figure; lang: string; chapterId: string; version: number }) {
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
      {src ? <img src={src} alt={fig.alt} lang={lang} loading="lazy" width={240} height={160} /> : <div className="skeleton" aria-hidden="true" />}
      <details>
        <summary>{t("figure.describe")}</summary>
        <p lang={lang}>{fig.longDescription}</p>
      </details>
    </figure>
  );
}

function ParagraphView({ p, level, compare, ladder }: { p: Paragraph; level: ReadingLevel; compare: ReadingLevel | null; ladder: number }) {
  const { data, highlight, setTab, askAbout } = useChapter();
  const audio = useAudio();
  const app = useApp();
  const [more, setMore] = useState(false);
  const [flagging, setFlagging] = useState(false);
  const [selected, setSelected] = useState<string | null>(null);
  const lang = data.content.targetLanguage;
  const seen = new Set<string>();
  const shownLevel: ReadingLevel = ladder === 3 ? "source" : level;
  const textLang = (l: ReadingLevel) => (l === "source" ? "en" : lang);
  const verified = p.sentences.every((s) => s.status === "verified");
  const eq = p.equationId ? data.content.equations?.find((e) => e.id === p.equationId) : undefined;
  const fig = p.figureId ? data.content.figures?.find((f) => f.id === p.figureId) : undefined;
  const Tag = p.kind === "heading" ? (`h${Math.min(4, (p.headingLevel ?? 1) + 1)}` as "h2") : "p";

  const listen = (sentenceId?: string) => {
    const queue = buildQueue(data, level, p.id);
    const start = sentenceId ? Math.max(0, queue.findIndex((q) => q.sentenceId === sentenceId)) : 0;
    audio.play(queue, start);
    if (level === "source") app.say(t("audio.source_note"));
  };

  const flag = async (reason: (typeof REASONS)[number]) => {
    const sentenceId = selected ?? p.sentences[0].id;
    await recordEvent("sentence_flagged", { sentenceId, reason }, { classCode: data.classCode, chapterId: data.pack.chapterId, chapterVersion: data.pack.version });
    app.say(t("flag.thanks"));
    setFlagging(false);
    void syncNow(data.classCode);
  };

  const renderSentence = (s: Paragraph["sentences"][number], lv: ReadingLevel) => (
    <span
      key={s.id + lv}
      className="sentence"
      data-sentence={s.id}
      data-current={audio.current?.sentenceId === s.id ? "true" : undefined}
      data-selected={selected === s.id ? "true" : undefined}
      lang={textLang(lv)}
      onClick={(ev) => {
        if ((ev.target as HTMLElement).closest("button")) return;
        setSelected(s.id);
        if (lv !== "source") listen(s.id);
      }}
    >
      {lv === "source" ? (ladder === 3 ? <SourceTerms text={s.source} /> : s.source) : <Markup text={s[lv]} lang={lang} ladder={ladder} seen={seen} />}{" "}
    </span>
  );

  return (
    <article
      id={`para-${p.id}`}
      className={`para para-${p.kind}`}
      data-paragraph={p.id}
      data-highlight={highlight === p.id ? "true" : undefined}
      tabIndex={-1}
      aria-label={t("para.label", { id: shortId(p.id) })}
    >
      {compare ? (
        <div className="compare">
          {p.sentences.map((s) => (
            <div key={s.id} className="compare-row">
              <div className="compare-cell">
                <span className="level-tag">{t(`level.${shownLevel}`)}</span>
                {renderSentence(s, shownLevel)}
              </div>
              <div className="compare-cell">
                <span className="level-tag">{t(`level.${compare}`)}</span>
                {renderSentence(s, compare)}
              </div>
            </div>
          ))}
        </div>
      ) : (
        <Tag className={p.kind === "heading" ? "para-heading" : undefined}>{p.sentences.map((s) => renderSentence(s, shownLevel))}</Tag>
      )}
      {eq && <EquationBlock eq={eq} lang={lang} />}
      {fig && <FigureBlock fig={fig} lang={lang} chapterId={data.pack.chapterId} version={data.pack.version} />}
      <div className="para-tools">
        {/* Checked paragraphs are the normal case and are said once at the top of the chapter; only an unchecked one is flagged here. */}
        {!verified && (
          <span className="verified-mark warn">
            <Icon name="help" size={14} />
            {t("para.unverified")}
          </span>
        )}
        <button type="button" className="icon-btn ghost" onClick={() => { listen(); setTab("chapter"); }} aria-label={t("para.listen_label", { id: shortId(p.id) })} title={t("para.listen")}>
          <Icon name="listen" size={18} />
        </button>
        <button type="button" className="icon-btn ghost" aria-expanded={more} aria-controls={`more-${p.id}`} onClick={() => { setMore((v) => !v); setFlagging(false); }} aria-label={t("para.more", { id: shortId(p.id) })} title={t("para.more_short")}>
          <span aria-hidden="true" className="more-dots">⋯</span>
        </button>
      </div>
      {more && (
        <div className="para-more" id={`more-${p.id}`} role="group" aria-label={t("para.more", { id: shortId(p.id) })}>
          <button type="button" className="mini-btn" aria-expanded={flagging} onClick={() => setFlagging((v) => !v)}>
            <Icon name="help" size={16} />{t("para.flag")}
          </button>
          <button type="button" className="mini-btn" onClick={() => { setMore(false); askAbout(t("para.ask_prompt", { text: p.sentences.map((x) => x[level === "source" ? "standard" : level]).join(" ").replace(/\[\[[^\]|]*\|?([^\]]*)\]\]/g, "$1").slice(0, 120) })); }}>
            <Icon name="ask" size={16} />{t("para.ask")}
          </button>
          <button type="button" className="mini-btn" onClick={() => {
            const url = `${location.href.split("#")[0]}#/chapter/${data.pack.chapterId}/read?p=${p.id}`;
            void navigator.clipboard?.writeText(url).then(() => app.say(t("para.link_copied")), () => app.say(url));
            setMore(false);
          }}>
            <Icon name="chapter" size={16} />{t("para.copy_link")}
          </button>
        </div>
      )}
      {flagging && (
        <div className="flag-box" role="group" aria-label={t("flag.title")}>
          <span>{t("flag.title")}</span>
          {REASONS.map((r) => (
            <button key={r} type="button" className="chip" onClick={() => void flag(r)}>
              {t(`flag.${r}`)}
            </button>
          ))}
        </div>
      )}
    </article>
  );
}

export function Reader() {
  const { data, level, setLevel, openParagraph } = useChapter();
  const app = useApp();
  const audio = useAudio();
  const [compare, setCompare] = useState<ReadingLevel | null>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const ladder = app.profile.prefs.ladder;
  const lang = data.content.targetLanguage;
  const chapterId = data.pack.chapterId;

  useEffect(() => {
    let timer: number | undefined;
    const io = new IntersectionObserver(
      (entries) => {
        const top = entries.filter((e) => e.isIntersecting).sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top)[0];
        const id = (top?.target as HTMLElement | undefined)?.dataset.paragraph;
        if (!id) return;
        window.clearTimeout(timer);
        timer = window.setTimeout(() => void updateProgress(chapterId, (p) => { p.lastParagraph = id; }), 600);
      },
      { threshold: 0.6 },
    );
    listRef.current?.querySelectorAll("[data-paragraph]").forEach((el) => io.observe(el));
    return () => {
      window.clearTimeout(timer);
      io.disconnect();
    };
  }, [chapterId, level, compare]);

  useEffect(() => {
    void getProgress(chapterId).then((p) => {
      if (p.lastParagraph && p.lastParagraph !== data.content.paragraphs[0]?.id) {
        document.getElementById(`para-${p.lastParagraph}`)?.scrollIntoView({ block: "start", behavior: "auto" });
      }
    });
  }, [chapterId, data.content.paragraphs]);

  const choose = async (l: ReadingLevel) => {
    setLevel(l);
    await updateProfile({ prefs: { ...app.profile.prefs, level: l } });
  };

  const others = LEVELS.filter((l) => l !== level);
  const license = data.pack.manifest.license;
  const allChecked = data.content.paragraphs.every((p) => p.sentences.every((s) => s.status === "verified"));

  return (
    <div className="reader">
      <div className="reader-top">
        <h2 lang={lang} className="reader-title">
          {data.content.title.target}
        </h2>
        <ul className="meta-chips">
          <li>{t("chapter.version", { v: data.pack.version })}</li>
          <li>{t("chapter.licence", { name: license.name })}</li>
          {!license.redistributable && <li>{t("chapter.no_share")}</li>}
          {allChecked && <li className="ok"><Icon name="check" size={14} /> {t("para.verified")}</li>}
        </ul>
        <div role="group" aria-label={t("level.label")} className="seg levels">
          {LEVELS.map((l) => (
            <button key={l} type="button" aria-pressed={level === l} className="seg-btn" onClick={() => void choose(l)}>
              {t(`level.${l}`)}
            </button>
          ))}
        </div>
        {level === "source" && <p className="muted small">{t("audio.source_note")}</p>}
        <div className="reader-actions">
          <button type="button" className="btn listen-btn" onClick={() => audio.play(buildQueue(data, level), 0)}>
            <Icon name="play" size={16} /> {t("reader.listen_all")}
          </button>
          <button type="button" className="btn ghost" onClick={() => { const first = data.content.paragraphs[0]; if (first) openParagraph(first.id); }}>
            {t("reader.to_top")}
          </button>
          <label className="inline-field compare-field">
            <span>{t("compare.with")}</span>
            <select value={compare ?? ""} onChange={(e) => setCompare((e.target.value || null) as ReadingLevel | null)}>
              <option value="">{t("compare.off")}</option>
              {others.map((l) => (
                <option key={l} value={l}>
                  {t(`level.${l}`)}
                </option>
              ))}
            </select>
          </label>
        </div>
      </div>
      <div ref={listRef} className="paras">
        {data.content.paragraphs.map((p) => (
          <ParagraphView key={p.id} p={p} level={level} compare={compare} ladder={ladder} />
        ))}
      </div>
    </div>
  );
}
