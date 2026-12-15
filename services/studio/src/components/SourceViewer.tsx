"use client";

import { useEffect, useRef, useState } from "react";
import { Modal } from "@/components/ui";
import { t } from "@/i18n";
import type { SourceView } from "@/lib/types";
import "./source-viewer.css";

const ZOOMS = [50, 75, 100, 125, 150, 200, 300];

/**
 * The uploaded file, page by page, the way document tools show a source: page thumbnails on the left, the page at a size you
 * choose, previous and next, and a page box. Uses the page pictures the pipeline already makes (works on phones, where a browser
 * cannot embed a PDF). Left and right arrows turn the page; plus and minus zoom.
 */
export function SourceViewer({ basePath, source, open, onClose, startPage = 1 }: {
  basePath: string; source: SourceView | null; open: boolean; onClose: () => void; startPage?: number;
}) {
  const pages = Math.max(1, source?.pages ?? 1);
  const [page, setPage] = useState(startPage);
  const [typed, setTyped] = useState(String(startPage));
  const [zoom, setZoom] = useState(100);
  const [failed, setFailed] = useState<Set<number>>(new Set());
  const main = useRef<HTMLDivElement>(null);
  const thumb = useRef<HTMLButtonElement>(null);

  // A different file or a new opening starts at its first (or requested) page.
  useEffect(() => {
    if (!open) return;
    const first = Math.min(Math.max(1, startPage), pages);
    // eslint-disable-next-line react-hooks/set-state-in-effect -- reset when the dialog opens
    setPage(first); setTyped(String(first)); setZoom(100); setFailed(new Set());
  }, [open, source?.sourceId, startPage, pages]);

  const go = (n: number) => {
    const next = Math.min(Math.max(1, n), pages);
    setPage(next);
    setTyped(String(next));
    main.current?.scrollTo({ top: 0 });
  };
  useEffect(() => { thumb.current?.scrollIntoView({ block: "nearest" }); }, [page]);

  if (!source) return null;
  const src = (n: number) => `${basePath}/sources/${source.sourceId}/pages/${n}`;
  const zoomBy = (dir: 1 | -1) => setZoom((z) => ZOOMS[Math.min(ZOOMS.length - 1, Math.max(0, ZOOMS.indexOf(z) + dir))] ?? 100);
  const onKey = (e: React.KeyboardEvent) => {
    if ((e.target as HTMLElement).tagName === "INPUT") return;
    if (e.key === "ArrowRight" || e.key === "PageDown") { e.preventDefault(); go(page + 1); }
    else if (e.key === "ArrowLeft" || e.key === "PageUp") { e.preventDefault(); go(page - 1); }
    else if (e.key === "+" || e.key === "=") { e.preventDefault(); zoomBy(1); }
    else if (e.key === "-") { e.preventDefault(); zoomBy(-1); }
  };

  return (
    <Modal open={open} onClose={onClose} size="xl" title={source.filename ?? t("sourceGone")}
      description={[source.pages ? (source.pages === 1 ? t("pageOne") : t("pagesN", { n: source.pages })) : "", t("viewerKeys")].filter(Boolean).join(" • ")}>
      <div className="sv" onKeyDown={onKey}>
        <div className="sv-bar" role="toolbar" aria-label={t("viewerToolbar")}>
          <button type="button" className="small" disabled={page <= 1} onClick={() => go(page - 1)} aria-label={t("viewerPrev")}>‹</button>
          <label className="sv-page">
            <span className="sr-only">{t("viewerPage")}</span>
            <input inputMode="numeric" value={typed} aria-label={t("viewerPage")}
              onChange={(e) => setTyped(e.target.value.replace(/\D/g, ""))}
              onBlur={() => go(Number(typed) || page)}
              onKeyDown={(e) => { if (e.key === "Enter") go(Number(typed) || page); }} />
            <span aria-hidden="true">{t("viewerOf", { n: pages })}</span>
          </label>
          <button type="button" className="small" disabled={page >= pages} onClick={() => go(page + 1)} aria-label={t("viewerNext")}>›</button>
          <span className="sv-gap" />
          <button type="button" className="small" disabled={zoom <= ZOOMS[0]} onClick={() => zoomBy(-1)} aria-label={t("viewerZoomOut")}>−</button>
          <button type="button" className="small sv-zoom" onClick={() => setZoom(100)} aria-label={t("viewerFit")}>{zoom}%</button>
          <button type="button" className="small" disabled={zoom >= ZOOMS[ZOOMS.length - 1]} onClick={() => zoomBy(1)} aria-label={t("viewerZoomIn")}>+</button>
        </div>
        <div className="sv-body">
          {pages > 1 && (
            <nav className="sv-thumbs" aria-label={t("viewerThumbs")}>
              {Array.from({ length: pages }, (_, i) => i + 1).map((n) => (
                <button key={n} type="button" ref={n === page ? thumb : undefined} className={n === page ? "on" : undefined} aria-current={n === page ? "page" : undefined}
                  onClick={() => go(n)} aria-label={`${t("viewerPage")} ${n}`}>
                  {/* eslint-disable-next-line @next/next/no-img-element -- served behind sign-in, at its own size */}
                  <img src={src(n)} alt="" loading="lazy" width={90} />
                  <span>{n}</span>
                </button>
              ))}
            </nav>
          )}
          <div className="sv-main" ref={main} tabIndex={0} role="region" aria-label={`${t("viewerPage")} ${page}`}>
            {failed.has(page) ? <p className="muted">{t("viewerMissing")}</p> : (
              // eslint-disable-next-line @next/next/no-img-element -- served behind sign-in, at its own size
              <img key={page} src={src(page)} alt={t("viewerAlt", { page, name: source.filename ?? "" })} style={{ width: `${zoom}%` }}
                onError={() => setFailed((f) => new Set(f).add(page))} />
            )}
          </div>
        </div>
      </div>
    </Modal>
  );
}
