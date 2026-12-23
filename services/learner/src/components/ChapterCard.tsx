/** A published chapter in full, with all its actions. Home shows the one or two that matter now. */
import { useApp } from "../state/app";
import type { ClassRow } from "../db/db";
import { t } from "../i18n";
import { formatBytes } from "../lib/crypto";
import type { ClassChapter } from "../lib/types";
import { go } from "../state/hooks";
import { useChapterItem, type ChapterItem } from "../state/chapterItem";
import { isAudioClip } from "../sync/install";
import { useState } from "react";
import { languageName } from "../lib/chapterLanguage";
import { LanguagePicker } from "./LanguagePicker";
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

/** Audio download and sharing: what a downloaded chapter offers besides opening it. */
export function ChapterExtras({ item, chapter }: { item: ChapterItem; chapter: ClassChapter }) {
  const app = useApp();
  const [picking, setPicking] = useState(false);
  const { pack, audioSize, redistributable, prog } = item;
  if (!pack) return null;
  return (
    <>
      {((!pack.audioReady && audioSize > 0) || redistributable || item.hasEnglish) && (
        <div className="more-menu">
          {item.hasEnglish && (
            <button type="button" className="btn ghost pill lang-btn" aria-haspopup="dialog" onClick={() => setPicking(true)}>
              <Icon name="globe" size={20} /> {t("language.button", { name: languageName(item.language === "en" ? "en" : pack.manifest.targetLanguage) })}
            </button>
          )}
          {!pack.audioReady && audioSize > 0 && (
            <button type="button" className="btn ghost pill" disabled={!!prog || !app.online} onClick={() => void app.downloadAudio(chapter.chapterId)}>
              <Icon name="listen" size={20} /> {t("audio.download", { size: formatBytes(audioSize) })}
            </button>
          )}
          {redistributable && (
            <button type="button" className="btn ghost pill" onClick={() => void item.share()}>
              <Icon name="share" size={20} /> {t("share.export")}
            </button>
          )}
        </div>
      )}
      {!redistributable && <p className="muted small">{t("share.blocked")}</p>}
      {picking && (
        <LanguagePicker current={item.language} classLanguage={pack.manifest.targetLanguage} english={item.hasEnglish} onPick={item.setLanguage} onClose={() => setPicking(false)} />
      )}
    </>
  );
}

export function ChapterCard({ row, chapter, number, eyebrow }: { row: ClassRow; chapter: ClassChapter; number: number; eyebrow?: string }) {
  const item = useChapterItem(row, chapter);
  const { app, pack, progress, path, step, sizes, nativeTitle, update, prog, installing, msg, learn } = item;
  return (
    <div className={`card chapter-card${pack ? " opens" : ""}`} onClick={(e) => { if (pack && !(e.target as HTMLElement).closest("button, a, input, select")) learn(); }}>
      {eyebrow && <p className="eyebrow-line">{eyebrow}</p>}
      <div className="chapter-top">
        <span className="chapter-no" aria-hidden="true">{String(number).padStart(2, "0")}</span>
        <div className="chapter-head">
          <h3>{chapter.title}</h3>
          {nativeTitle && nativeTitle !== chapter.title && <p className="chapter-native" lang={item.lang}>{nativeTitle}</p>}
        </div>
      </div>
      <p className="chapter-meta">
        {pack && <span className="badge ok">✓ {t("chapter.ready")}</span>}
        {item.isNew && <span className="badge info">{t("chapter.new")}</span>}
        {update && <span className="badge warn">{t("chapter.update_chip")}</span>}
        <span className="muted small">
          {t("chapter.version", { v: pack?.version ?? chapter.version })} ·{" "}
          {pack ? t("chapter.size_installed", { size: formatBytes(pack.manifest.files.filter((f) => f.role === "client" && (pack.audioReady || !isAudioClip(f.path))).reduce((n, f) => n + f.bytes, 0)) }) : sizes ? t("chapter.size_core", { size: formatBytes(sizes.core), audio: formatBytes(sizes.audio) }) : t("chapter.size_all", { size: formatBytes(chapter.clientBytes) })}
        </span>
      </p>
      {pack && path && progress?.opened && (
        <ul className="path-mini">
          {path.steps.map((x) => (
            <li key={x.id} className={x.done ? "done" : path.next === x.id ? "now" : ""}>
              {t(`step.short.${x.id}`)}
              {x.done && <span className="sr-only">, {t("step.done")}</span>}
            </li>
          ))}
        </ul>
      )}
      <InstallNotes item={item} />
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
            {step ? `${t("learn.continue")}: ${t(`step.${step}`)}` : t("chapter.open")} <Icon name="arrow" size={20} />
          </button>
        )}
      </div>
      {pack && step && (
        <button type="button" className="link-btn see-all" onClick={learn}>{t("learn.see_all")} ›</button>
      )}
      <ChapterExtras item={item} chapter={chapter} />
      {!app.online && !pack && <p className="muted small">{t("install.need_online")}</p>}
      {msg && <p role="status" className="muted small">{msg}</p>}
    </div>
  );
}
