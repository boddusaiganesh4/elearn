/** A published chapter in full, with all its actions. Home shows the one or two that matter now. */
import type { ClassRow } from "../db/db";
import { t } from "../i18n";
import { formatBytes } from "../lib/crypto";
import type { ClassChapter } from "../lib/types";
import { go } from "../state/hooks";
import { useChapterItem, type ChapterItem } from "../state/chapterItem";
import { useState } from "react";
import { ChapterMenu } from "./ChapterMenu";
import { Icon } from "./Icon";

export function InstallNotes({ item }: { item: ChapterItem }) {
  const { prog, installing, error, update } = item;
  return (
    <>
      {update && (
        <p className="notice-text" role="status">
          {t("chapter.update_text", { size: formatBytes(update.bytes) })}
          {update.changelog ? ` ${t("chapter.changelog")}: ${update.changelog}` : ""}
        </p>
      )}
      {prog && prog !== "audio" && <progress value={prog.bytesDone} max={Math.max(1, prog.bytesTotal)} aria-label={t("install.progress")} />}
      {prog === "audio" && <p role="status" className="muted">{t("audio.installing")}</p>}
      {installing && !prog && <p className="muted small">{t("install.resume_note")}</p>}
      {error && (
        <p role="alert" className="error-text">
          {error} {error === t("install.quota") && <button type="button" className="link-btn" onClick={() => go("/settings")}>{t("install.free_space")}</button>}
        </p>
      )}
    </>
  );
}

export function ChapterCard({ row, chapter, number, eyebrow }: { row: ClassRow; chapter: ClassChapter; number: number; eyebrow?: string }) {
  const item = useChapterItem(row, chapter);
  const { app, pack, progress, path, step, sizes, nativeTitle, update, prog, installing, msg, learn } = item;
  const [more, setMore] = useState(false);
  const opened = !!progress?.opened;
  return (
    <div className={`card chapter-card${pack ? " opens" : ""}`} onClick={(e) => { if (pack && !(e.target as HTMLElement).closest("button, a, input, select, [role=dialog]")) learn(); }}>
      {eyebrow && <p className="eyebrow-line">{eyebrow}</p>}
      <div className="chapter-top">
        <span className="chapter-no" aria-hidden="true">{String(number).padStart(2, "0")}</span>
        <div className="chapter-head">
          <h3>{chapter.title}</h3>
          {nativeTitle && nativeTitle !== chapter.title && <p className="chapter-native" lang={item.lang}>{nativeTitle}</p>}
        </div>
        {pack && (
          <button type="button" className="icon-btn ghost card-more" aria-haspopup="dialog" aria-label={t("book.more", { title: chapter.title })} onClick={() => setMore(true)}>
            <Icon name="more" size={20} />
          </button>
        )}
      </div>
      <p className="chapter-meta">
        {item.isNew && <span className="badge info">{t("chapter.new")}</span>}
        {update && <span className="badge warn">{t("chapter.update_chip")}</span>}
        {!pack && (
          <span className="muted small">
            {sizes ? t("chapter.size_core", { size: formatBytes(sizes.core), audio: formatBytes(sizes.audio) }) : t("chapter.size_all", { size: formatBytes(chapter.clientBytes) })}
          </span>
        )}
      </p>
      {pack && !opened && <p className="ready-line">✓ {t("chapter.ready_line")}</p>}
      {pack && path && opened && (
        <ul className="path-mini">
          {path.steps.map((x) => (
            <li key={x.id} className={x.done ? "done" : path.next === x.id ? "now" : ""}>
              {t(`step.short.${x.id}`)}
              {x.done && <span className="sr-only">, {t("step.done")}</span>}
            </li>
          ))}
        </ul>
      )}
      {!more && <InstallNotes item={item} />}
      <div className="actions">
        {!pack && (
          <button type="button" className="btn ghost wide" disabled={!!prog || !app.online} onClick={item.install}>
            <Icon name="download" size={20} /> {installing ? t("install.resume") : t("install.download")}
          </button>
        )}
        {pack && update && (
          <button type="button" className="btn wide" disabled={!!prog || !app.online} onClick={item.install}>
            {t("install.update")}
          </button>
        )}
        {pack && (
          <button type="button" className={update ? "btn ghost wide" : "btn wide"} onClick={item.resume}>
            {step ? `${t("learn.continue")}: ${t(`step.${step}`)}` : opened ? t("chapter.open") : t("chapter.start")} <Icon name="arrow" size={20} />
          </button>
        )}
      </div>
      {pack && step && (
        <button type="button" className="link-btn see-all" onClick={learn}>{t("learn.see_all")} ›</button>
      )}
      {!app.online && !pack && <p className="muted small">{t("install.need_online")}</p>}
      {msg && !more && <p role="status" className="muted small">{msg}</p>}
      {more && <ChapterMenu item={item} chapter={chapter} title={t("menu.title")} onClose={() => setMore(false)} />}
    </div>
  );
}
