"use client";

/** The book behind a chapter: page numbers on the teacher's screens and the original page one click away. */
import { createContext, useContext, useState } from "react";
import { Modal } from "@/components/ui";
import { Icon } from "@/components/icons";
import { t } from "@/i18n";
import type { Draft, PageInfo } from "@/lib/types";
import "./pages-view.css";

type Book = { pages: PageInfo[]; src: (n: number) => string; open: (n: number) => void };
const BookContext = createContext<Book | null>(null);
export const useBook = () => useContext(BookContext);

/** Where a draft's page pictures are served from. */
export const pageBase = (chapterBase: string, draft: Pick<Draft, "draftId">) => `${chapterBase}/page-pictures/${draft.draftId}`;

export function PageModal({ pages, src, at, onGo, onClose }: { pages: PageInfo[]; src: (n: number) => string; at: number | null; onGo: (n: number) => void; onClose: () => void }) {
  const i = pages.findIndex((p) => p.n === at);
  const page = pages[i];
  const [failed, setFailed] = useState("");
  if (!page) return null;
  const url = src(page.n);
  return (
    <Modal open onClose={onClose} size="lg" title={t("pageN", { p: page.label })} description={page.title}>
      <div className="pg-view" onKeyDown={(e) => {
        if (e.key === "ArrowRight" && pages[i + 1]) onGo(pages[i + 1].n);
        else if (e.key === "ArrowLeft" && pages[i - 1]) onGo(pages[i - 1].n);
      }}>
        <div className="pg-view-bar">
          <button type="button" className="small" disabled={i === 0} onClick={() => onGo(pages[i - 1].n)}>‹ {t("viewerPrev")}</button>
          <span>{t("pipePageOf", { p: i + 1, n: pages.length })}</span>
          <button type="button" className="small" disabled={i === pages.length - 1} onClick={() => onGo(pages[i + 1].n)}>{t("viewerNext")} ›</button>
        </div>
        {failed === url ? <p className="fig-missing">{t("pagePictureMissing")}</p> : (
          // eslint-disable-next-line @next/next/no-img-element -- served behind sign-in, at its own size
          <img src={url} alt={t("pagePictureAlt", { p: page.label })} onError={() => setFailed(url)} />
        )}
      </div>
    </Modal>
  );
}

/** Gives everything inside it the pages of this draft and the original-page dialog. Does nothing for chapters without pages. */
export function BookProvider({ base, pages, children }: { base: string; pages?: PageInfo[]; children: React.ReactNode }) {
  const [at, setAt] = useState<number | null>(null);
  if (!pages) return <>{children}</>;
  const src = (n: number) => `${base}/${n}`;
  return (
    <BookContext.Provider value={{ pages, src, open: setAt }}>
      {children}
      <PageModal pages={pages} src={src} at={at} onGo={setAt} onClose={() => setAt(null)} />
    </BookContext.Provider>
  );
}

/** A small "Original page" button. */
export function OriginalButton({ page }: { page?: number }) {
  const book = useBook();
  const info = book?.pages.find((p) => p.n === page);
  if (!book || !info) return null;
  return (
    <button type="button" className="pg-original" onClick={() => book.open(info.n)}>
      <Icon name="eye" size={14} /> {t("pageOriginal")}<span className="sr-only">: {t("pageN", { p: info.label })}</span>
    </button>
  );
}

/** The line that starts each page's text: its number and the way to the original. */
export function PageHead({ page }: { page?: number }) {
  const info = useBook()?.pages.find((p) => p.n === page);
  if (!info) return null;
  return (
    <p className="pg-head">
      <strong>{t("pageN", { p: info.label })}</strong>
      <span>{info.title}</span>
      <OriginalButton page={info.n} />
    </p>
  );
}
