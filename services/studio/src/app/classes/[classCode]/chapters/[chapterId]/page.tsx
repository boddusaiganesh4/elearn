"use client";

import { use } from "react";
import { Workspace } from "@/components/Workspace";

export default function ChapterPage({ params }: { params: Promise<{ classCode: string; chapterId: string }> }) {
  const { classCode, chapterId } = use(params);
  return <Workspace classCode={classCode} chapterId={chapterId} />;
}
