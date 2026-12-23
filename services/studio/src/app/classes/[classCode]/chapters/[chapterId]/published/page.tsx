"use client";

import Link from "next/link";
import { use, useEffect, useState } from "react";
import { t } from "@/i18n";
import { Blank, PageProblem } from "@/components/Blank";
import { CopyNotice } from "@/components/CopyNotice";
import { ErrorAlert, Loading } from "@/components/common";
import { FigureBase } from "@/components/FigureImage";
import { Icon } from "@/components/icons";
import { Preview } from "@/components/Preview";
import { BookProvider, pageBase } from "@/components/PageViewer";
import { Breadcrumb } from "@/components/ui";
import { ApiProblem, chapterPath, get } from "@/lib/web/api";
import type { ChapterProject, ClassView, Draft } from "@/lib/types";
import "../../../../../pages.css";

/** "What learners see now" (plan 5.5): the last published revision, read-only, whatever is in the draft today. */
export default function PublishedPage({ params }: { params: Promise<{ classCode: string; chapterId: string }> }) {
  const { classCode, chapterId } = use(params);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [chapter, setChapter] = useState<ChapterProject | null>(null);
  const [error, setError] = useState<unknown>(null);
  const [missing, setMissing] = useState<unknown>(null);
  const [className, setClassName] = useState(classCode);
  useEffect(() => {
    get<ClassView>(`/v1/classes/${classCode}`).then((c) => setClassName(c.name)).catch(() => undefined);
    get<Draft>(`${chapterPath(classCode, chapterId)}/draft/published`).then(setDraft).catch(setError);
    get<ChapterProject>(chapterPath(classCode, chapterId)).then(setChapter).catch(setMissing);
  }, [classCode, chapterId]);
  if (missing) return <PageProblem error={missing} backHref={`/classes/${classCode}`} backLabel={t("openClass")} />;
  if (chapter?.linkedFrom) return <div className="page published-page"><Breadcrumb items={[{ href: "/", label: t("navClasses") }, { href: `/classes/${classCode}`, label: className }, { label: chapter.title }]} /><CopyNotice chapter={chapter} /></div>;
  const pending = chapter && chapter.status !== "published" && chapter.publishedVersion;
  // Not found on the published draft of a chapter that exists means nothing has been published yet.
  const never = error instanceof ApiProblem && error.code === "not_found";
  const open = `/classes/${classCode}/chapters/${chapterId}`;
  return (
    <div className="page published-page">
      <Breadcrumb items={[{ href: "/", label: t("navClasses") }, { href: `/classes/${classCode}`, label: className }, { href: open, label: chapter?.title ?? chapterId }, { label: t("seeNowLink") }]} />
      <header className="page-head">
        <div>
          <h1>{t("seeNowTitle", { title: chapter?.title ?? chapterId })}</h1>
          {chapter?.publishedVersion && (
            <p className="muted" role="note">
              <span className="chip ok">{t("versionN", { v: chapter.publishedVersion })}</span> {t("seeNowVersion", { v: chapter.publishedVersion })}{pending ? ` ${t("seeNowPending")}` : ""}
            </p>
          )}
        </div>
        {!never && (
          <div className="row-actions">
            <Link className="btn" href={`${open}/handout`}><Icon name="printer" size={18} />{t("handoutLink")}</Link>
            <Link className="btn" href={open}><Icon name="pen" size={18} />{t("seeNowOpenDraft")}</Link>
          </div>
        )}
      </header>
      {never ? (
        <div className="card">
          <Blank icon="eyeOff" level={2} title={t("seeNowNone")} actions={<Link className="btn primary" href={open}>{t("seeNowOpenDraft")}</Link>}>
            <p>{t("seeNowNoneHelp")}</p>
          </Blank>
        </div>
      ) : (
        <>
          <ErrorAlert error={error} />
          {!draft ? (error ? null : <Loading />) : <section className="card"><FigureBase.Provider value={`${chapterPath(classCode, chapterId)}/figures/${draft.draftId}`}><BookProvider base={pageBase(chapterPath(classCode, chapterId), draft)} pages={draft.content.pages}><Preview draft={draft} /></BookProvider></FigureBase.Provider></section>}
        </>
      )}
    </div>
  );
}
