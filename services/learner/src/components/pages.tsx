/** The pages of the book behind a chapter: the picture of a page, the grid of all pages and the line that starts each page in Read. */
import { useEffect, useState } from "react";
import { getFileBytes } from "../db/db";
import { t } from "../i18n";
import type { Content, PageInfo } from "../lib/types";
import { useChapter } from "../state/chapter";
import { Dialog } from "./Dialog";
import { Icon } from "./Icon";

/** The page a list of paragraphs comes from (the first one that says). */
export function pageOf(content: Content, paragraphIds: string[]): PageInfo | undefined {
  const n = content.paragraphs.find((p) => p.page && paragraphIds.includes(p.id))?.page;
  return content.pages?.find((p) => p.n === n);
}

/** "From the chapter", with the book's page number when the chapter has pages. */
export function fromLabel(content: Content, paragraphIds: string[]): string {
  const page = pageOf(content, paragraphIds);
  return page ? t("practice.from_page", { p: page.label }) : t("practice.from");
}

/** The stored picture of a page as an address: undefined while loading, null when it is not on the phone. */
export function usePageImage(chapterId: string, version: number, file: string | undefined): string | null | undefined {
  const [src, setSrc] = useState<{ file?: string; url?: string | null }>({});
  useEffect(() => {
    let url: string | undefined;
    let live = true;
    const done = (value: string | null) => live && setSrc({ file, url: value });
    if (!file) done(null);
    else
      void getFileBytes(chapterId, version, file).then((bytes) => {
        if (!bytes || !live) return done(null);
        url = URL.createObjectURL(new Blob([bytes], { type: "image/jpeg" }));
        done(url);
      }, () => done(null));
    return () => {
      live = false;
      if (url) URL.revokeObjectURL(url);
    };
  }, [chapterId, version, file]);
  return src.file === file ? src.url : undefined;
}

function Thumb({ page }: { page: PageInfo }) {
  const { data } = useChapter();
  const src = usePageImage(data.pack.chapterId, data.pack.version, page.image);
  return src ? <img src={src} alt="" loading="lazy" /> : <span className="page-blank" aria-hidden="true" />;
}

export function PageGrid({ current, onPick, onClose }: { current?: number; onPick: (n: number) => void; onClose: () => void }) {
  const { data } = useChapter();
  return (
    <Dialog sheet title={t("page.go")} onClose={onClose}>
      <ul className="thumbs">
        {(data.content.pages ?? []).map((p) => (
          <li key={p.n}>
            <button type="button" aria-current={p.n === current ? "page" : undefined} onClick={() => onPick(p.n)}>
              <Thumb page={p} />
              <span>{t("page.n", { p: p.label })}</span>
              {p.mode !== "explain" && <small>{t(p.mode === "short" ? "page.short" : "page.skip")}</small>}
            </button>
          </li>
        ))}
      </ul>
    </Dialog>
  );
}

/** Where a page of the book starts in Read: its number, its name, and the way to the page itself. */
export function PageHead({ page, onOriginal, hideTitle }: { page: PageInfo; onOriginal: () => void; hideTitle?: boolean }) {
  const { data } = useChapter();
  return (
    <div className="pagehead" data-page={page.n}>
      <div className="pagehead-row">
        <p className="grow"><span className="pagehead-n"><span className="sr-only">{t("page.word")} </span>{page.label}</span>{!hideTitle && <b lang={data.content.targetLanguage}>{page.title}</b>}</p>
        <button type="button" className="link-btn" onClick={onOriginal} aria-label={t("page.original_n", { p: page.label })}><Icon name="file" size={18} /> {t("page.original")}</button>
      </div>
      {page.mode === "short" && <p><span className="badge info">{t("page.short")}</span></p>}
      {page.mode === "skip" && <p className="muted small">{t("page.skipped")}</p>}
    </div>
  );
}
