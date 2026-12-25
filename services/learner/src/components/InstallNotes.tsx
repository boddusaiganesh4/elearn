/** What is going on with a chapter's download: an update, progress, an interrupted download or an error. */
import { t } from "../i18n";
import { formatBytes } from "../lib/crypto";
import type { ChapterItem } from "../state/chapterItem";
import { go } from "../state/hooks";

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
      {prog && prog !== "audio" && (
        <span className="bar" role="progressbar" aria-label={t("install.progress")} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round((prog.bytesDone / Math.max(1, prog.bytesTotal)) * 100)}>
          <span style={{ width: `${(prog.bytesDone / Math.max(1, prog.bytesTotal)) * 100}%` }} />
        </span>
      )}
      {prog === "audio" && <p role="status" className="muted">{t("audio.installing")}</p>}
      {installing && !prog && <p className="muted small">{t("install.resume_note")}</p>}
      {error && (
        <p role="alert" className="error-text">
          {error} {error === t("install.quota") && <button type="button" className="link-btn" onClick={() => go("/settings/storage")}>{t("install.free_space")}</button>}
        </p>
      )}
    </>
  );
}
