"use client";

import { useState } from "react";
import { Icon } from "@/components/icons";
import { Modal } from "@/components/ui";
import { t } from "@/i18n";
import { chapterPath, del, messageOf } from "@/lib/web/api";
import type { ChapterProject } from "@/lib/types";

/** A chapter that is being drafted or built cannot be deleted: the pipeline would write into it afterwards. */
export const canDelete = (c: ChapterProject) => c.status !== "drafting" && c.status !== "building";

/** A button that asks first, then deletes the chapter, its drafts and the learner questions about it. */
export function DeleteChapter({ classCode, chapter, className = "", onDeleted }: {
  classCode: string;
  chapter: ChapterProject;
  className?: string;
  onDeleted: (title: string) => void | Promise<void>;
}) {
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>(null);

  async function remove() {
    setBusy(true);
    setError(null);
    try {
      await del(chapterPath(classCode, chapter.chapterId));
      setOpen(false);
      await onDeleted(chapter.title);
    } catch (e) {
      setError(e);
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <button type="button" className={`danger-text ${className}`} onClick={() => { setError(null); setOpen(true); }}>
        <Icon name="trash" size={16} /> {t("deleteChapter")}<span className="sr-only"> {chapter.title}</span>
      </button>
      {open && (
        <Modal open size="sm" busy={busy} onClose={() => setOpen(false)} title={t("deleteChapterTitle", { title: chapter.title })} description={t("deleteChapterBody")}
          footer={
            <>
              <button type="button" onClick={() => setOpen(false)} disabled={busy}>{t("cancel")}</button>
              <button type="button" className="danger-solid" onClick={() => void remove()} disabled={busy}>{busy ? t("working") : t("deleteChapterConfirm")}</button>
            </>
          }>
          {chapter.publishedVersion ? <p>{t("deleteChapterPublished", { v: chapter.publishedVersion })}</p> : null}
          {error ? <p className="notice bad" role="alert">{messageOf(error)}</p> : null}
        </Modal>
      )}
    </>
  );
}
