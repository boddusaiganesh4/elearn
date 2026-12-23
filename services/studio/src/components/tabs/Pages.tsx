"use client";

/** One page of the book at a time: what students get from it (Explain, Short or Skip) and the text they read. */
import { useState } from "react";
import { t, type Key } from "@/i18n";
import { ErrorAlert } from "@/components/common";
import { kindLabel } from "@/components/ChapterParts";
import { FigureImage } from "@/components/FigureImage";
import { useBook } from "@/components/PageViewer";
import { ListDetail, Toolbar, useSelected } from "@/components/tabs/kit";
import { flagRows } from "@/lib/web/flags";
import { plainText } from "@/lib/web/markers";
import { shortId } from "@/lib/web/labels";
import type { Draft, PageMode } from "@/lib/types";

const MODES: PageMode[] = ["explain", "short", "skip"];
const MODE_LABEL: Record<PageMode, Key> = { explain: "modeExplain", short: "modeShort", skip: "modeSkip" };
const MODE_HINT: Record<PageMode, Key> = { explain: "modeExplainHint", short: "modeShortHint", skip: "modeSkipHint" };

export function PagesEditor({ draft, update, readOnly, busyPage, onRewrite, onResolve }: {
  draft: Draft;
  update: (fn: (d: Draft) => void) => void;
  readOnly: boolean;
  /** The page being made again right now, if any. */
  busyPage: number | null;
  onRewrite: (page: number, mode: PageMode) => Promise<void>;
  onResolve: (flagId: string, resolved: boolean) => void;
}) {
  const book = useBook();
  const pages = draft.content.pages ?? [];
  const [selected, setSelected] = useSelected(pages.map((p) => String(p.n)));
  const [asked, setAsked] = useState<{ page: number; mode: PageMode } | null>(null);
  const [level, setLevel] = useState<"standard" | "simple">("standard");
  const [error, setError] = useState<unknown>(null);
  const page = pages.find((p) => String(p.n) === selected);
  if (!page) return null;

  const lang = draft.content.targetLanguage;
  const flags = flagRows(draft).filter((f) => !f.resolved && f.paragraphId);
  const flagsOn = (n: number) => {
    const ids = new Set(draft.content.paragraphs.filter((p) => p.page === n).map((p) => p.id));
    return flags.filter((f) => ids.has(f.paragraphId!));
  };
  const mine = draft.content.paragraphs.filter((p) => p.page === page.n);
  const pending = asked?.page === page.n ? asked.mode : null;
  const count = (mode: PageMode) => pages.filter((p) => p.mode === mode).length;

  async function remake(mode: PageMode) {
    setError(null);
    setAsked(null);
    try { await onRewrite(page!.n, mode); } catch (e) { setError(e); }
  }

  return (
    <div>
      <Toolbar summary={t("pagesSummary", { n: pages.length, e: count("explain"), s: count("short"), k: count("skip") })} />
      <ListDetail label={t("tabPages")} noun={t("pageNoun")} selected={selected} onSelect={(id) => { setSelected(id); setError(null); }}
        entries={pages.map((p) => ({
          id: String(p.n),
          title: t("pageN", { p: p.label }),
          sub: <span lang={lang}>{p.title}</span>,
          mark: (
            <span className={`chip pg-summary-chip ${flagsOn(p.n).length ? "warn" : p.mode === "explain" ? "ok" : ""}`}>
              {flagsOn(p.n).length ? <><span aria-hidden="true">⚑ </span><span className="sr-only">{t("pageNeedsCheck")} </span></> : null}{t(MODE_LABEL[p.mode])}
            </span>
          ),
        }))}>
        <div className="pg-top">
          {book && (
            <button type="button" className="pg-thumb" onClick={() => book.open(page.n)}>
              {/* eslint-disable-next-line @next/next/no-img-element -- served behind sign-in, at its own size */}
              <img src={book.src(page.n)} alt={t("pagePictureAlt", { p: page.label })} loading="lazy" />
              <span>{t("pageView")}</span>
            </button>
          )}
          <div className="pg-choose">
            <h3>{t("pageN", { p: page.label })}</h3>
            <p className="fx-label" id="pg-get">{t("studentsGet")}</p>
            <div className="seg" role="group" aria-labelledby="pg-get">
              {MODES.map((m) => (
                <button type="button" key={m} aria-pressed={(pending ?? page.mode) === m} disabled={readOnly || busyPage !== null}
                  onClick={() => setAsked(m === page.mode ? null : { page: page.n, mode: m })}>{t(MODE_LABEL[m])}</button>
              ))}
            </div>
            <p className="fx-hint">{t(MODE_HINT[pending ?? page.mode])}</p>
            {page.reason && !pending && <p className="muted" lang="en">{t("pageWhy", { reason: page.reason })}</p>}
            {pending && (
              <div className="notice" role="alert">
                <p>{t("pageRemake", { p: page.label, mode: t(MODE_LABEL[pending]) })}</p>
                <div className="row">
                  <button type="button" className="primary small" disabled={readOnly} onClick={() => void remake(pending)}>{t("pageRemakeGo")}</button>
                  <button type="button" className="small" onClick={() => setAsked(null)}>{t("cancel")}</button>
                </div>
              </div>
            )}
            {busyPage === page.n && <p role="status">{t("pageRemaking", { p: page.label })}</p>}
          </div>
        </div>
        <ErrorAlert error={error} />

        {flagsOn(page.n).map((f) => (
          <p key={f.id} className="notice">
            {shortId(f.message)}{" "}
            <button type="button" className="small" disabled={readOnly} onClick={() => onResolve(f.id, true)}>{t("resolve")}</button>
          </p>
        ))}

        <div className="fx">
          <label className="fx-label" htmlFor="pg-title">{t("pageTitle")}</label>
          <input id="pg-title" lang={lang} value={page.title} maxLength={120} readOnly={readOnly}
            onChange={(e) => update((d) => { const p = d.content.pages?.find((x) => x.n === page.n); if (p) p.title = e.target.value; })} />
        </div>

        {mine.length === 0 ? <p className="muted">{t("pageSkipped")}</p> : (
          <div className="seg" role="group" aria-label={t("previewLevel")}>
            {(["standard", "simple"] as const).map((l) => (
              <button type="button" key={l} aria-pressed={level === l} onClick={() => setLevel(l)}>{t(l === "standard" ? "levelStandard" : "levelSimple")}</button>
            ))}
          </div>
        )}
        {mine.map((p) => (
          <section key={p.id} className="pg-para" aria-label={`Paragraph ${shortId(p.id)}`}>
            <p className="muted">{shortId(p.id)} · {kindLabel(p.kind)}</p>
            {p.kind === "figure" && <FigureImage id={p.figureId} alt={draft.content.figures?.find((f) => f.id === p.figureId)?.alt ?? ""} lang={lang} />}
            {p.sentences.map((s) => {
              const set = (field: "source" | "standard" | "simple", value: string) => update((d) => {
                const found = d.content.paragraphs.find((x) => x.id === p.id)?.sentences.find((x) => x.id === s.id);
                if (found) found[field] = value;
              });
              return (
                <div key={s.id} className="pg-pair">
                  {readOnly ? (
                    <>
                      <p lang="en">{s.source}</p>
                      <p lang={lang}>{plainText(s[level])}</p>
                    </>
                  ) : (
                    <>
                      <textarea lang="en" aria-label={`${t("englishExplanation")} ${shortId(s.id)}`} value={s.source} onChange={(e) => set("source", e.target.value)} />
                      <textarea lang={lang} aria-label={`${t(level === "standard" ? "levelStandard" : "levelSimple")} ${shortId(s.id)}`} value={s[level]} onChange={(e) => set(level, e.target.value)} />
                    </>
                  )}
                </div>
              );
            })}
          </section>
        ))}
      </ListDetail>
    </div>
  );
}
