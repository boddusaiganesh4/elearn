"use client";

import Link from "next/link";
import { use, useEffect, useState } from "react";
import { t } from "@/i18n";
import { ErrorAlert, Loading } from "@/components/common";
import { Preview } from "@/components/Preview";
import { chapterPath, get } from "@/lib/web/api";
import type { ChapterProject, Draft } from "@/lib/types";

/** "What learners see now" (plan 5.5): the last published revision, read-only, whatever is in the draft today. */
export default function PublishedPage({ params }: { params: Promise<{ classCode: string; chapterId: string }> }) {
  const { classCode, chapterId } = use(params);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [chapter, setChapter] = useState<ChapterProject | null>(null);
  const [error, setError] = useState<unknown>(null);
  useEffect(() => {
    get<Draft>(`${chapterPath(classCode, chapterId)}/draft/published`).then(setDraft).catch(setError);
    get<ChapterProject>(chapterPath(classCode, chapterId)).then(setChapter).catch(() => undefined);
  }, [classCode, chapterId]);
  const pending = chapter && chapter.status !== "published" && chapter.publishedVersion;
  return (
    <div className="page">
      <p><Link href={`/classes/${classCode}`}>{t("backToClass")}</Link></p>
      <h1>{t("seeNowTitle", { title: chapter?.title ?? chapterId })}</h1>
      {chapter?.publishedVersion && <p className="info" role="note">{t("seeNowVersion", { v: chapter.publishedVersion })}{pending ? ` ${t("seeNowPending")}` : ""}</p>}
      <ErrorAlert error={error} />
      {!draft ? (error ? null : <Loading />) : <section className="card"><Preview draft={draft} /></section>}
      <p><Link className="btn" href={`/classes/${classCode}/chapters/${chapterId}`}>{t("seeNowOpenDraft")}</Link></p>
    </div>
  );
}
