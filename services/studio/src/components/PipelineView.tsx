"use client";

import { useEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import { t, type Key } from "@/i18n";
import { fmtTime } from "@/components/common";
import { Icon, type IconName } from "@/components/icons";
import { languageName } from "@/lib/languages";
import { get } from "@/lib/web/api";
import { cropStyle, pagesRead, stageIndex, STAGES, type Stage } from "@/lib/web/pipeline";
import type { JobView, PageBlock, PageLayout, SourceView } from "@/lib/types";

const STAGE_META: Record<Stage, { icon: IconName; label: Key }> = {
  extract: { icon: "scan", label: "pipeRead" },
  pages: { icon: "file", label: "pipePages2" },
  ids: { icon: "list", label: "pipeNumber" },
  translate: { icon: "translate", label: "pipeTranslate" },
  verify: { icon: "check", label: "pipeVerify" },
  generate: { icon: "sparkle", label: "pipeBuild" },
};
const OUTPUTS: Key[] = ["tileGlossary", "tileMindmap", "tileSummary", "tileQuiz", "tileFlashcards", "tileQa"];
/** One page is on screen this long while the reader keeps up, and this long while it is catching up. */
const PAGE_MS = 1100;
const CATCH_UP_MS = 450;
/** After every page has been read the viewer keeps leafing through them, more slowly. */
const LEAF_MS = 2600;
const FIGURES_SHOWN = 12;

const count = (blocks: PageBlock[], kind: PageBlock["kind"]) => blocks.filter((b) => b.kind === kind).length;

/**
 * A draft being made, shown with the teacher's own pages: each page is read one after another, with the headings, text
 * and pictures the pipeline finds on it. The stage flow and the percentage are the job's own.
 */
export function PipelineView({ basePath, job, running, source, language, onOpen }: {
  basePath: string;
  job?: JobView;
  /** False once the draft has arrived. */
  running: boolean;
  source?: SourceView;
  language: string;
  onOpen: () => void;
}) {
  const total = source?.kind === "txt" ? 0 : source?.pages ?? 0;
  const stage: Stage = running ? (STAGES.find((s) => s === job?.stage) ?? "extract") : "generate";
  const percent = running ? job?.percent ?? 0 : 100;
  const queued = running && job?.status === "queued";
  const waiting = running && job?.status === "paused_quota";
  const target = pagesRead(job, running, total);

  const [paused, setPaused] = useState(false);
  const [walk, setWalk] = useState({ read: 0, page: 1 });
  const [layouts, setLayouts] = useState<Record<number, PageLayout>>({});
  const asked = useRef(new Set<number>());
  const strip = useRef<HTMLOListElement>(null);
  const sourceBase = source ? `${basePath}/sources/${source.sourceId}/pages` : "";
  const readAll = total > 0 && walk.read >= total;

  // Turn the pages: forward while there is one left to read, then round and round.
  useEffect(() => {
    if (paused || waiting || !total) return;
    const next = walk.read < target ? (walk.read === 0 ? 0 : target - walk.read > 2 || !running ? CATCH_UP_MS : PAGE_MS) : walk.read >= total && running ? LEAF_MS : null;
    if (next === null) return;
    const id = setTimeout(() => setWalk((w) => (w.read < target ? { read: w.read + 1, page: w.read + 1 } : { read: w.read, page: (w.page % total) + 1 })), next);
    return () => clearTimeout(id);
  }, [walk, target, total, paused, waiting, running]);

  // Fetch the blocks of the page on screen and the next one.
  useEffect(() => {
    if (!sourceBase || !total) return;
    for (const n of [walk.page, Math.min(total, walk.page + 1)]) {
      if (asked.current.has(n)) continue;
      asked.current.add(n);
      get<PageLayout>(`${sourceBase}/${n}/layout`).then((l) => setLayouts((all) => ({ ...all, [n]: l }))).catch(() => asked.current.delete(n));
      const ahead = new Image();
      ahead.src = `${sourceBase}/${n}`;
    }
  }, [walk.page, sourceBase, total]);

  // Keep the current thumbnail in view without moving the page itself.
  useEffect(() => {
    const list = strip.current;
    const item = list?.children[walk.page - 1] as HTMLElement | undefined;
    if (list && item) list.scrollTo?.({ left: item.offsetLeft - list.clientWidth / 2 + item.offsetWidth / 2, behavior: "smooth" });
  }, [walk.page]);

  const layout = layouts[walk.page];
  const figures = useMemo(() => {
    const found: { page: number; block: PageBlock; layout: PageLayout }[] = [];
    for (let n = 1; n <= walk.read; n++) for (const block of layouts[n]?.blocks ?? []) if (block.kind === "figure") found.push({ page: n, block, layout: layouts[n] });
    return found;
  }, [layouts, walk.read]);

  const log: string[] = [];
  if (source?.filename) log.push(t("pipeLogOpened", { file: source.filename, n: source.pages ?? 1 }));
  for (let n = Math.max(1, walk.read - 2); n <= walk.read; n++) {
    const l = layouts[n];
    if (l) log.push(l.scanned ? t("pipeLogScanned", { p: n }) : t("pipeLogPage", { p: n, text: count(l.blocks, "text") + count(l.blocks, "heading") + count(l.blocks, "equation"), figures: count(l.blocks, "figure") }));
  }
  for (let i = 1; i <= stageIndex(stage); i++) log.push(t(`stage_${STAGES[i]}` as Key));
  if (!running) log.push(t("pipeLogDone"));

  const lang = languageName(language);
  const headline = !running ? t("pipeReady") : queued ? t("pipeQueued") : t(`stage_${stage}` as Key);
  // While pages are still being turned for the first time the viewer shows reading, whatever the job has moved on to.
  const look: Stage | "done" = !readAll && total ? "extract" : running ? stage : "done";
  const excerpt = layout?.blocks.find((b) => b.kind === "text" && b.text)?.text;

  return (
    <section className={`pipe${paused || waiting ? " is-paused" : ""}`} aria-labelledby="pipe-h">
      <header className="pipe-head">
        <div>
          <h2 id="pipe-h">{running ? t("draftingTitle") : t("pipeReady")}</h2>
          <p className="muted">{running ? t("draftingHelp") : t("pipeReadyHelp")}</p>
        </div>
        <div className="row">
          {total > 0 && (
            <button type="button" className="small" aria-pressed={paused} onClick={() => setPaused(!paused)}>
              <Icon name={paused ? "play" : "pause"} size={16} /> {paused ? t("pipePlay") : t("pipePause")}
            </button>
          )}
          {!running && <button type="button" className="primary" onClick={onOpen}>{t("pipeOpen")} <Icon name="arrow" size={16} /></button>}
        </div>
      </header>
      {waiting && <p className="notice" role="status">{t("pausedQuota", { time: fmtTime(job?.resumesAt) })}</p>}
      <p className="sr-only" role="status">{headline}</p>

      <div className="pipe-stage">
        <ol className="pipe-flow" aria-label={t("workflow")}>
          {STAGES.map((s, i) => {
            const at = running ? stageIndex(stage) : STAGES.length;
            const state = i < at ? "done" : i === at && !queued ? "active" : "todo";
            return (
              <li key={s} className={state} aria-current={state === "active" ? "step" : undefined}>
                <span className="pipe-node"><Icon name={state === "done" ? "tick" : STAGE_META[s].icon} size={20} /></span>
                <span>{t(STAGE_META[s].label, { lang })}</span>
                <span className="sr-only">: {state === "done" ? t("checkDone") : state === "active" ? t("pipeNow") : t("checkTodo")}</span>
              </li>
            );
          })}
        </ol>

        <div className="pipe-progress">
          <div className="row">
            <span>{headline}</span>
            <span>{total > 0 && walk.read > 0 ? `${t("pipePageOf", { p: walk.page, n: total })} · ` : ""}{percent}%</span>
          </div>
          <div className="pipe-bar" role="progressbar" aria-label={t("draftingTitle")} aria-valuemin={0} aria-valuemax={100} aria-valuenow={percent}>
            <span style={{ width: `${percent}%` }} />
          </div>
        </div>

        <div className="pipe-body">
          {total > 0 && source ? (
            <figure className="pipe-viewer">
              <div className={`pipe-sheet look-${look}`} style={{ aspectRatio: layout ? `${layout.width} / ${layout.height}` : "3 / 4" }}>
                {/* eslint-disable-next-line @next/next/no-img-element -- a picture from our own API, sized by the sheet */}
                <img key={walk.page} src={`${sourceBase}/${walk.page}`} alt={t("pipePageAlt", { p: walk.page, n: total, file: source.filename ?? "" })} />
                <div className="pipe-boxes" key={`b${walk.page}`} aria-hidden="true">
                  {layout?.blocks.map((b, i) => (
                    <span key={i} className={`pipe-box ${b.kind}`} data-n={i + 1}
                      style={{ left: `${b.box[0] * 100}%`, top: `${b.box[1] * 100}%`, width: `${b.box[2] * 100}%`, height: `${b.box[3] * 100}%`, "--i": i } as CSSProperties} />
                  ))}
                </div>
                {running && look === "extract" && <span className="pipe-scan" aria-hidden="true" />}
              </div>
              <figcaption>{t("pipePageOf", { p: walk.page, n: total })}</figcaption>
            </figure>
          ) : (
            <div className="pipe-viewer pipe-textfile"><Icon name="file" size={48} /><p>{source?.filename ?? t("sourceCard")}</p></div>
          )}

          <div className="pipe-side">
            {look === "translate" && excerpt && (
              <div className="pipe-card pipe-translate" aria-hidden="true">
                <p lang="en">{excerpt}</p>
                <Icon name="chevron" size={18} />
                <p className="pipe-ghost"><span /><span /><small>{lang}</small></p>
              </div>
            )}
            {(look === "generate" || look === "done") && (
              <ul className="pipe-outputs" aria-label={t("panelOutputs")}>
                {OUTPUTS.map((k, i) => <li key={k} style={{ "--i": i } as CSSProperties}><Icon name={look === "done" ? "tick" : "sparkle"} size={14} /> {t(k)}</li>)}
              </ul>
            )}
            {figures.length > 0 && (
              <div className="pipe-card">
                <h3>{t("pipeFigures", { n: figures.length })}</h3>
                <ul className="pipe-figures">
                  {figures.slice(-FIGURES_SHOWN).map((f) => (
                    <li key={`${f.page}-${f.block.box.join()}`}>
                      <span role="img" aria-label={t("pipeFigureAlt", { p: f.page })}
                        style={{ ...cropStyle(f.block.box, f.layout), backgroundImage: `url("${sourceBase}/${f.page}")` }} />
                    </li>
                  ))}
                </ul>
              </div>
            )}
            <div className="pipe-card">
              <h3>{t("pipeLog")}</h3>
              <ul className="pipe-log">
                {log.slice(-6).map((line) => <li key={line}>{line}</li>)}
              </ul>
            </div>
          </div>
        </div>

        {total > 1 && (
          <ol className="pipe-strip" ref={strip} aria-label={t("pipePages")} tabIndex={0}>
            {Array.from({ length: total }, (_, i) => i + 1).map((n) => (
              <li key={n} className={`${n <= walk.read ? "read" : ""}${n === walk.page && walk.read ? " now" : ""}`}>
                {/* eslint-disable-next-line @next/next/no-img-element -- thumbnails of our own pages, loaded as they scroll in */}
                <img src={`${sourceBase}/${n}`} alt="" loading="lazy" />
                <span>{n}<span className="sr-only">: {n <= walk.read ? t("pipePageRead") : t("checkTodo")}</span></span>
                {n <= walk.read && <i aria-hidden="true"><Icon name="tick" size={12} /></i>}
              </li>
            ))}
          </ol>
        )}
      </div>
    </section>
  );
}
