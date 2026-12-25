/** The original pages of the book, exactly as printed, one under the other: zoom, jump, see them all, and ask for one to be explained. */
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { t } from "../../i18n";
import type { PageInfo } from "../../lib/types";
import { useChapter } from "../../state/chapter";
import { back, chapterPath, navigate, openedFrom, parseHash } from "../../state/router";
import { closeSheet } from "../Dialog";
import { Dock } from "../Footer";
import { Icon } from "../Icon";
import { PageGrid, usePageImage } from "../pages";

const ZOOMS = [100, 160, 220];

/** One page. Its picture is read from the phone when the page comes near, and let go when it is far away. */
function BookPage({ page, onZoom }: { page: PageInfo; onZoom: () => void }) {
  const { data } = useChapter();
  const ref = useRef<HTMLElement>(null);
  const [near, setNear] = useState(false);
  useEffect(() => {
    const watch = new IntersectionObserver(([e]) => setNear(e.isIntersecting), { rootMargin: "1500px 0px" });
    if (ref.current) watch.observe(ref.current);
    return () => watch.disconnect();
  }, []);
  const src = usePageImage(data.pack.chapterId, data.pack.version, near ? page.image : undefined);
  return (
    <figure ref={ref} data-page={page.n}>
      {src ? <img src={src} alt={t("page.alt", { p: page.label })} onDoubleClick={onZoom} /> : <div className="page-blank">{near && src === null && <p className="error-text" role="alert">{t("page.missing")}</p>}</div>}
      <figcaption>{t("page.book", { p: page.label })}</figcaption>
    </figure>
  );
}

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
  /** The page the student scrolled to: the address follows, and nothing has to move. */
  const reached = useRef<number | undefined>(undefined);
  /** Until when scrolling is the app's own. */
  const quiet = useRef(0);

  const show = (n: number) => navigate(chapterPath(chapterId, "pages", { pg: String(n) }), { replace: true });
  const close = () => back(chapterPath(chapterId, "read"));

  useLayoutEffect(() => {
    if (!page || reached.current === page.n) return;
    reached.current = page.n;
    quiet.current = Date.now() + 300;
    scroll.current?.querySelector(`[data-page="${page.n}"]`)?.scrollIntoView({ block: "start" });
  }, [page]);
  useLayoutEffect(() => {
    quiet.current = Date.now() + 300;
    scroll.current?.querySelector(`[data-page="${reached.current}"]`)?.scrollIntoView({ block: "start", inline: "center" });
  }, [zoom]);
  const onScroll = () => {
    const box = scroll.current;
    if (!box || Date.now() < quiet.current) return;
    const middle = box.getBoundingClientRect().top + box.clientHeight * 0.4;
    const n = Number([...box.querySelectorAll<HTMLElement>("[data-page]")].find((el) => el.getBoundingClientRect().bottom > middle)?.dataset.page);
    if (!n || n === reached.current) return;
    reached.current = n;
    show(n);
  };

  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (grid) return;
      if (e.key === "ArrowRight" && pages[at + 1]) show(pages[at + 1].n);
      else if (e.key === "ArrowLeft" && pages[at - 1]) show(pages[at - 1].n);
      else if (e.key === "Escape") close();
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
        <button type="button" className="btn" data-back-close onClick={close}>{t("common.back")}</button>
      </div>
    );
  }
  return (
    <div className="page-viewer" role="dialog" aria-modal="true" aria-label={t("page.book", { p: page.label })}>
      <header className="reader-bar">
        <button type="button" className="icon-btn ghost" data-back-close onClick={close} aria-label={t("common.back")}><Icon name="back" /></button>
        <h1 className="reader-name">{t("page.book", { p: page.label })}<small>{t("read.page", { n: at + 1, total: pages.length })}</small></h1>
        <button type="button" className="icon-btn ghost" disabled={zoom === 0} onClick={() => setZoom(zoom - 1)} aria-label={t("page.zoom_out")}><Icon name="minus" /></button>
        <button type="button" className="icon-btn ghost" disabled={zoom === ZOOMS.length - 1} onClick={() => setZoom(zoom + 1)} aria-label={t("page.zoom_in")}><Icon name="plus" /></button>
        <button type="button" className="icon-btn ghost" onClick={() => setGrid(true)} aria-label={t("page.all")}><Icon name="study" /></button>
        <Dock small />
      </header>
      <div ref={scroll} className="page-viewer-body" tabIndex={0} onScroll={onScroll}>
        <div style={{ width: `${ZOOMS[zoom]}%` }}>
          {pages.map((p) => <BookPage key={p.n} page={p} onZoom={() => setZoom(zoom ? 0 : 1)} />)}
        </div>
      </div>
      <footer>
        {!first && <p className="muted small">{t("page.skipped")}</p>}
        <div className="partbar">
          <button type="button" className="btn" disabled={at === 0} onClick={() => show(pages[at - 1].n)} aria-label={t("page.prev")}><Icon name="chevron-left" size={18} /> {t("read.prev")}</button>
          <button type="button" className="btn primary" disabled={!first} onClick={explain}>{t("page.explain")}</button>
          <button type="button" className="btn" disabled={at === pages.length - 1} onClick={() => show(pages[at + 1].n)} aria-label={t("page.next")}>{t("read.next")} <Icon name="chevron-right" size={18} /></button>
        </div>
      </footer>
      {grid && (
        <PageGrid
          current={page.n}
          onClose={() => setGrid(false)}
          onPick={(n) => closeSheet(() => setGrid(false), () => show(n))}
        />
      )}
    </div>
  );
}
