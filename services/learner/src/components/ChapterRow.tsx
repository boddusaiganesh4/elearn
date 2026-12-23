/** A line of a textbook's chapter list. Tap to download or open; the rest is behind the three dots. */
import { useState } from "react";
import type { ClassRow } from "../db/db";
import { t } from "../i18n";
import { formatBytes } from "../lib/crypto";
import type { ClassChapter } from "../lib/types";
import { useChapterItem } from "../state/chapterItem";
import { ChapterExtras, InstallNotes } from "./ChapterCard";
import { closeSheet, Dialog } from "./Dialog";
import { Icon } from "./Icon";

export function LockedRow({ number, title }: { number: number; title: string }) {
  return (
    <li className="book-row locked">
      <span className="chapter-no" aria-hidden="true">{number}</span>
      <span className="book-main">
        <strong>{title}</strong>
        <span className="book-state">{t("book.locked")}</span>
      </span>
      <span className="book-end" aria-hidden="true"><Icon name="lock" size={20} /></span>
    </li>
  );
}

export function ChapterRow({ row, chapter, number, title }: { row: ClassRow; chapter: ClassChapter; number: number; title: string }) {
  const item = useChapterItem(row, chapter);
  const { app, pack, progress, path, sizes, update, prog, msg } = item;
  const [more, setMore] = useState(false);
  const done = path?.steps.filter((s) => s.done).length ?? 0;
  const total = path?.steps.length ?? 0;
  const finished = !!pack && total > 0 && done === total;
  const state = !pack
    ? prog ? t("book.downloading") : app.online ? t("book.get", { size: formatBytes(sizes ? sizes.core : chapter.clientBytes) }) : t("install.need_online")
    : finished ? t("book.all_done") : progress?.opened ? t("book.steps", { n: done, total }) : t("book.not_started");

  return (
    <li className={`book-row${finished ? " done" : ""}`}>
      <span className="chapter-no" aria-hidden="true">{finished ? <Icon name="check" size={20} /> : number}</span>
      <button type="button" className="book-main" disabled={!pack && (!!prog || !app.online)} onClick={pack ? item.learn : item.install}>
        <strong>{title}</strong>
        <span className="book-state">
          {item.isNew && <span className="badge info">{t("chapter.new")}</span>} {update && <span className="badge warn">{t("chapter.update_chip")}</span>} {state}
        </span>
        {pack && progress?.opened && total > 0 && <span className="bar" aria-hidden="true"><span style={{ width: `${(done / total) * 100}%` }} /></span>}
      </button>
      {pack ? (
        <button type="button" className="icon-btn ghost book-end" aria-label={t("book.more", { title })} onClick={() => setMore(true)}>
          <Icon name="more" size={20} />
        </button>
      ) : (
        <span className="book-end" aria-hidden="true"><Icon name="download" size={20} /></span>
      )}
      {!more && <div className="book-notes"><InstallNotes item={item} /></div>}
      {more && (
        <Dialog title={title} sheet onClose={() => setMore(false)}>
          <InstallNotes item={item} />
          <div className="actions">
            {update && <button type="button" className="btn wide" disabled={!!prog || !app.online} onClick={item.install}>{t("install.update")}</button>}
            <button type="button" className={update ? "btn ghost wide" : "btn wide"} onClick={() => { closeSheet(() => setMore(false)); window.setTimeout(item.resume, 0); }}>
              {t("chapter.open")} <Icon name="arrow" size={20} />
            </button>
          </div>
          <ChapterExtras item={item} chapter={chapter} />
          {msg && <p role="status" className="muted small">{msg}</p>}
        </Dialog>
      )}
    </li>
  );
}
