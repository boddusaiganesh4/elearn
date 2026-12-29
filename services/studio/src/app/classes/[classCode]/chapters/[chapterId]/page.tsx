"use client";

import { Suspense, use } from "react";
import { Loading } from "@/components/common";
import { Workspace } from "@/components/Workspace";
import "../../../chapter.css";
import "../../../flow.css";

export default function ChapterPage({ params }: { params: Promise<{ classCode: string; chapterId: string }> }) {
  const { classCode, chapterId } = use(params);
  // The workspace keeps its panel, tab and sentence in the URL (useSearchParams), which needs a Suspense boundary.
  return (
    <Suspense fallback={<div className="page"><Loading /></div>}>
      <Workspace classCode={classCode} chapterId={chapterId} />
    </Suspense>
  );
}
