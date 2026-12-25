/** The ⋮ of a downloaded chapter (UI §6.1): language, audio, sharing and removing it. One panel at a time. */
import { useState } from "react";
import { deleteDownload } from "../db/db";
import { t } from "../i18n";
import { languageName } from "../lib/chapterLanguage";
import { formatBytes } from "../lib/crypto";
import type { ClassChapter } from "../lib/types";
import type { ChapterItem } from "../state/chapterItem";
import { isAudioClip } from "../sync/install";
import { useApp } from "../state/app";
import { InstallNotes } from "./InstallNotes";
import { closeSheet, Dialog } from "./Dialog";
import { LanguagePicker } from "./LanguagePicker";
import { Row } from "./Rows";

export function ChapterMenu({ item, chapter, title, onClose }: { item: ChapterItem; chapter: ClassChapter; title: string; onClose: () => void }) {
  const app = useApp();
  const [view, setView] = useState<"menu" | "language" | "delete">("menu");
  const { pack, audioSize, prog } = item;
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
      <div className="list">
        {item.hasEnglish && (
          <Row icon="globe" tone={5} title={t("language.title")} sub={languageName(item.language === "en" ? "en" : pack.manifest.targetLanguage)} onClick={() => setView("language")} />
        )}
        {audioSize > 0 && (pack.audioReady ? (
          <Row icon="listen" tone={2} title={t("menu.audio_here")} sub={formatBytes(audioSize)} />
        ) : (
          <Row icon="download" title={t("menu.audio_get")} sub={app.online ? formatBytes(audioSize) : t("install.need_online")} disabled={!!prog || !app.online} onClick={() => void app.downloadAudio(chapter.chapterId)} />
        ))}
        <Row icon="trash" title={t("menu.delete")} sub={t("menu.delete_sub")} danger onClick={() => setView("delete")} />
      </div>
      <p className="muted small">{t("menu.about", { v: pack.version, size })}</p>
    </Dialog>
  );
}
