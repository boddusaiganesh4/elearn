/** The chapter path of a downloaded chapter, kept up to date while the learner studies. */
import { useEffect, useState } from "react";
import { db, getJson, type PackRow } from "../db/db";
import { chapterSteps, type PathState, type StepId } from "../lib/path";
import type { Content, Mindmap, Study } from "../lib/types";
import { useLive } from "./hooks";
import { chapterPath } from "./router";

/** Where "Continue" goes: the practice left halfway, else the next step, else the chapter's Learn page. */
export function stepRoute(chapterId: string, state: PathState, lastParagraph?: string): string {
  const step: StepId | undefined = state.resume?.id ?? state.next;
  if (!step) return chapterPath(chapterId);
  return step === "read" ? chapterPath(chapterId, "read", { p: lastParagraph }) : chapterPath(chapterId, step);
}

export function usePathState(pack: PackRow | undefined): PathState | undefined {
  const progress = useLive(async () => (pack ? await db.progress.get(pack.chapterId) : undefined), [pack?.chapterId], undefined);
  const [files, setFiles] = useState<{ content: Content; study: Study; mindmap: Mindmap } | null>(null);
  useEffect(() => {
    if (!pack) return setFiles(null);
    let live = true;
    void Promise.all([
      getJson<Content>(pack.chapterId, pack.version, "content.json"),
      getJson<Study>(pack.chapterId, pack.version, "study.json"),
      getJson<Mindmap>(pack.chapterId, pack.version, "mindmap.json"),
    ]).then(([content, study, mindmap]) => live && content && study && mindmap && setFiles({ content, study, mindmap }));
    return () => {
      live = false;
    };
  }, [pack?.chapterId, pack?.version]);
  return files ? chapterSteps(files.content, files.study, files.mindmap, progress) : undefined;
}

/** How far each chapter on the phone is, by chapter id. Undefined until it is known for the first time. */
export type Steps = Map<string, { done: number; total: number }>;
export const allDone = (s: { done: number; total: number } | undefined): boolean => !!s && s.total > 0 && s.done === s.total;

// Kept between pages, so that a page that opens or folds up has its lists at once.
let known: Steps | undefined;

export function useSteps(packs: PackRow[]): Steps | undefined {
  const key = packs.map((p) => `${p.chapterId}@${p.version}`).join();
  return useLive<Steps | undefined>(
    async () => {
      const all: Steps = new Map();
      for (const pack of packs) {
        const [content, study, mindmap, progress] = await Promise.all([
          getJson<Content>(pack.chapterId, pack.version, "content.json"),
          getJson<Study>(pack.chapterId, pack.version, "study.json"),
          getJson<Mindmap>(pack.chapterId, pack.version, "mindmap.json"),
          db.progress.get(pack.chapterId),
        ]);
        if (!content || !study || !mindmap) continue;
        const { steps } = chapterSteps(content, study, mindmap, progress);
        all.set(pack.chapterId, { done: steps.filter((x) => x.done).length, total: steps.length });
      }
      return (known = all);
    },
    [key],
    known,
  );
}
