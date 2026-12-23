/** The ⋮ of a downloaded chapter (UI §6.1): language, audio, sharing and removing it. One panel at a time. */
import { useState, type ReactNode } from "react";
import { deleteDownload } from "../db/db";
import { t } from "../i18n";
import { languageName } from "../lib/chapterLanguage";
import { formatBytes } from "../lib/crypto";
import type { ClassChapter } from "../lib/types";
import type { ChapterItem } from "../state/chapterItem";
import { isAudioClip } from "../sync/install";
import { useApp } from "../state/app";
import { InstallNotes } from "./ChapterCard";
import { closeSheet, Dialog } from "./Dialog";
import { Icon } from "./Icon";
import { LanguagePicker } from "./LanguagePicker";

function Row({ icon, title, sub, onClick, disabled, danger }: { icon: string; title: string; sub?: string; onClick?: () => void; disabled?: boolean; danger?: boolean }) {
  const inside = (
    <>
      <span className="menu-icon" aria-hidden="true"><Icon name={icon} size={20} /></span>
      <span className="menu-text">
        <span className="menu-title">{title}</span>
        {sub && <span className="menu-sub">{sub}</span>}
      </span>
    </>
  );
  // A row that only says something is not a button.
  if (!onClick) return <p className="menu-row">{inside}</p>;
  return <button type="button" className={`menu-row${danger ? " is-danger" : ""}`} disabled={disabled} onClick={onClick}>{inside}</button>;
}

export function ChapterMenu({ item, chapter, title, lead, onClose }: { item: ChapterItem; chapter: ClassChapter; title: string; lead?: ReactNode; onClose: () => void }) {
  const app = useApp();
  const [view, setView] = useState<"menu" | "language" | "delete">("menu");
  const { pack, audioSize, redistributable, prog, msg } = item;
  if (!pack) return null;

  if (view === "language") {
    return <LanguagePicker current={item.language} classLanguage={pack.manifest.targetLanguage} english={item.hasEnglish} onPick={item.setLanguage} onClose={onClose} />;
  }
  if (view === "delete") {
    return (
      <Dialog sheet title={t("menu.delete_title")} onClose={onClose}>
        <p>{t("menu.delete_body")}</p>
        <button
          type="button"
          className="btn danger-btn"
          onClick={() => {
            // The panel leaves first, so the list underneath is not pulled from under it.
            closeSheet(onClose);
            window.setTimeout(() => void deleteDownload(chapter.chapterId).then(() => app.say(t("settings.deleted"))), 0);
          }}
        >
          {t("menu.delete")}
        </button>
      </Dialog>
    );
  }

  const size = formatBytes(pack.manifest.files.filter((f) => f.role === "client" && (pack.audioReady || !isAudioClip(f.path))).reduce((n, f) => n + f.bytes, 0));
  return (
    <Dialog sheet title={title} onClose={onClose}>
      <InstallNotes item={item} />
      {lead}
      <div className="menu-list">
        {item.hasEnglish && (
          <Row icon="globe" title={t("language.title")} sub={languageName(item.language === "en" ? "en" : pack.manifest.targetLanguage)} onClick={() => setView("language")} />
        )}
        {audioSize > 0 && (pack.audioReady ? (
          <Row icon="listen" title={t("menu.audio_here")} sub={formatBytes(audioSize)} />
        ) : (
          <Row icon="download" title={t("menu.audio_get")} sub={app.online ? formatBytes(audioSize) : t("install.need_online")} disabled={!!prog || !app.online} onClick={() => void app.downloadAudio(chapter.chapterId)} />
        ))}
        {redistributable ? (
          <Row icon="share" title={t("share.export")} sub={t("menu.share_sub")} onClick={() => void item.share()} />
        ) : (
          <Row icon="lock" title={t("share.export")} sub={t("share.blocked")} />
        )}
        <Row icon="trash" title={t("menu.delete")} sub={t("menu.delete_sub")} danger onClick={() => setView("delete")} />
      </div>
      {msg && <p role="status" className="muted small">{msg}</p>}
      <p className="muted small">{t("menu.about", { v: pack.version, size })}</p>
    </Dialog>
  );
}
