"use client";

/** Which page of the book a student's question is about, and that page one click away. */
import { useEffect, useState } from "react";
import { PageModal, pageBase } from "@/components/PageViewer";
import { t } from "@/i18n";
import { chapterPath, get } from "@/lib/web/api";
import type { Draft } from "@/lib/types";
import "./pages-view.css";

// One read of each published chapter per visit, however many questions point into it.
const drafts = new Map<string, Promise<Draft | null>>();
export function published(base: string) {
  let found = drafts.get(base);
  if (!found) {
    found = get<Draft>(`${base}/draft/published`).catch(() => { drafts.delete(base); return null; });
    drafts.set(base, found);
  }
  return found;
}

export function QuestionPage({ classCode, chapterId, paragraphId }: { classCode: string; chapterId?: string; paragraphId?: string }) {
  const [draft, setDraft] = useState<Draft | null>(null);
  const [at, setAt] = useState<number | null>(null);
  const base = chapterId ? chapterPath(classCode, chapterId) : "";
  useEffect(() => {
    let live = true;
    if (base && paragraphId) void published(base).then((d) => { if (live) setDraft(d); });
    return () => { live = false; };
  }, [base, paragraphId]);

  const pages = draft?.content.pages;
  const n = draft?.content.paragraphs.find((p) => p.id === paragraphId)?.page;
  const page = pages?.find((p) => p.n === n);
  if (!draft || !pages || !page) return null;
  const src = (i: number) => `${pageBase(base, draft)}/${i}`;
  return (
    <>
      <button type="button" className="pg-original" onClick={() => setAt(page.n)}>{t("pageN", { p: page.label })} · {t("pageOriginal")}</button>
      <PageModal pages={pages} src={src} at={at} onGo={setAt} onClose={() => setAt(null)} />
    </>
  );
}
