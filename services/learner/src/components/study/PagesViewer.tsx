/** The original page of the book, exactly as printed: zoom, turn, see them all, and ask for it to be explained. */
import { useEffect, useRef, useState } from "react";
import { t } from "../../i18n";
import { useChapter } from "../../state/chapter";
import { back, chapterPath, navigate, openedFrom, parseHash } from "../../state/router";
import { Dock } from "../Footer";
import { Icon } from "../Icon";
import { PageGrid, usePageImage } from "../pages";

const ZOOMS = [100, 160, 220];

export default function PagesViewer({ pg }: { pg?: string }) {
  const { data } = useChapter();
  const chapterId = data.pack.chapterId;
  const pages = data.content.pages ?? [];
  const at = Math.max(0, pages.findIndex((p) => String(p.n) === pg));
  const page = pages[at];
  const [zoom, setZoom] = useState(0);
  const [grid, setGrid] = useState(false);
  const opened = useRef(page?.n);
  const scroll = useRef<HTMLDivElement>(null);
  const src = usePageImage(chapterId, data.pack.version, page?.image);

  const show = (n: number) => {
    navigate(chapterPath(chapterId, "pages", { pg: String(n) }), { replace: true });
    scroll.current?.scrollTo(0, 0);
  };
  const close = () => back(chapterPath(chapterId, "read"));

  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.key === "ArrowRight" && pages[at + 1]) show(pages[at + 1].n);
      else if (e.key === "ArrowLeft" && pages[at - 1]) show(pages[at - 1].n);
      else if (e.key === "Escape" && !grid) close();
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  });

  const first = page ? data.content.paragraphs.find((p) => p.page === page.n) : undefined;
  const explain = () => {
    if (!first) return;
    const before = openedFrom();
    const from = before ? parseHash(before) : undefined;
    // Opened from Read and still on the same page: going back is the same place in the text.
    if (from?.tab === "read" && !from.tool && page.n === opened.current) history.back();
    else navigate(chapterPath(chapterId, "read", { p: first.id }), { replace: true });
  };

  if (!page) {
    return (
      <div className="page-viewer" role="dialog" aria-label={t("page.all")}>
        <p className="pad">{t("page.none")}</p>
        <button type="button" className="btn" onClick={close}>{t("common.back")}</button>
      </div>
    );
  }
  return (
    <div className="page-viewer" role="dialog" aria-modal="true" aria-label={t("page.n", { p: page.label })}>
      <header className="page-viewer-bar">
        <button type="button" className="icon-btn ghost" data-back-close onClick={close} aria-label={t("common.back")}>
          <Icon name="back" />
        </button>
        <h1>
          {t("page.n", { p: page.label })}
          <span className="muted small">{t("page.of", { n: at + 1, total: pages.length })}</span>
        </h1>
        <button type="button" className="icon-btn ghost" disabled={zoom === 0} onClick={() => setZoom(zoom - 1)} aria-label={t("page.zoom_out")}>−</button>
        <button type="button" className="icon-btn ghost" disabled={zoom === ZOOMS.length - 1} onClick={() => setZoom(zoom + 1)} aria-label={t("page.zoom_in")}>+</button>
        <button type="button" className="icon-btn ghost" onClick={() => setGrid(true)} aria-label={t("page.all")} title={t("page.all")}><Icon name="study" /></button>
        <Dock small />
      </header>
      <div ref={scroll} className="page-viewer-body" tabIndex={0}>
        {src === undefined ? (
          <div className="skeleton" role="status" aria-label={t("common.loading")} />
        ) : src === null ? (
          <p className="pad error-text" role="alert">{t("page.missing")}</p>
        ) : (
          <img src={src} alt={t("page.alt", { p: page.label })} style={{ width: `${ZOOMS[zoom]}%` }} onDoubleClick={() => setZoom(zoom ? 0 : 1)} />
        )}
      </div>
      <footer className="page-viewer-foot">
        <button type="button" className="btn ghost" disabled={at === 0} onClick={() => show(pages[at - 1].n)} aria-label={t("page.prev")}>
          <Icon name="chevron-left" size={18} /> {t("read.prev")}
        </button>
        <button type="button" className="btn" disabled={!first} onClick={explain}>{t("page.explain")}</button>
        <button type="button" className="btn ghost" disabled={at === pages.length - 1} onClick={() => show(pages[at + 1].n)} aria-label={t("page.next")}>
          {t("read.next")} <Icon name="chevron-right" size={18} />
        </button>
      </footer>
      {!first && <p className="muted small page-viewer-note">{t("page.skipped")}</p>}
      {grid && (
        <PageGrid
          current={page.n}
          onClose={() => setGrid(false)}
          onPick={(n) => {
            setGrid(false);
            show(n);
          }}
        />
      )}
    </div>
  );
}
