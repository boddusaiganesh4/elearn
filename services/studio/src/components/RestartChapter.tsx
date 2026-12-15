"use client";

import { useState } from "react";
import { Icon } from "@/components/icons";
import { Modal } from "@/components/ui";
import { t } from "@/i18n";
import { chapterPath, messageOf, post } from "@/lib/web/api";
import type { ChapterProject } from "@/lib/types";

/** The states that have a finished draft to set aside. A failed chapter already offers a retry on its Sources step. */
export const canRestart = (c: ChapterProject) => c.draftRevision > 0 && ["draft_ready", "in_review", "approved", "built", "published"].includes(c.status);

/** A button that asks first, then sends the chapter back to the Sources step. */
export function RestartChapter({ classCode, chapter, className = "", before, onRestarted }: {
  classCode: string;
  chapter: ChapterProject;
  className?: string;
  /** Runs before the restart, to stop the editor's pending autosave. */
  before?: () => Promise<void>;
  onRestarted: () => void | Promise<void>;
}) {
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>(null);

  async function restart() {
    setBusy(true);
    setError(null);
    try {
      await before?.();
      await post(`${chapterPath(classCode, chapter.chapterId)}/restart`);
      await onRestarted();
      setOpen(false);
    } catch (e) {
      setError(e);
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <button type="button" className={className} onClick={() => { setError(null); setOpen(true); }}>
        <Icon name="refresh" size={16} /> {t("restart")}<span className="sr-only"> {chapter.title}</span>
      </button>
      {open && (
        <Modal open size="sm" busy={busy} onClose={() => setOpen(false)} title={t("restartTitle", { title: chapter.title })} description={t("restartBody")}
          footer={
            <>
              <button type="button" onClick={() => setOpen(false)} disabled={busy}>{t("cancel")}</button>
              <button type="button" className="danger" onClick={() => void restart()} disabled={busy}>{busy ? t("working") : t("restartConfirm")}</button>
            </>
          }>
          {chapter.publishedVersion ? <p>{t("restartPublished", { v: chapter.publishedVersion })}</p> : null}
          {error ? <p className="notice bad" role="alert">{messageOf(error)}</p> : null}
        </Modal>
      )}
    </>
  );
}
