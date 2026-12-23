import type { JobView, PageLayout } from "@/lib/types";

/** The draft job's stages, in the order the pipeline runs them. */
export const STAGES = ["extract", "pages", "ids", "translate", "verify", "generate"] as const;
export type Stage = (typeof STAGES)[number];

export const stageIndex = (stage: Stage) => STAGES.indexOf(stage);

/** Extraction covers percent 1 to 14 of a draft job (services/pipeline/app/jobs/draft_job.py). */
const EXTRACT_FROM = 1;
const EXTRACT_TO = 14;

/** How many of the file's pages the job has read so far. */
export function pagesRead(job: JobView | undefined, running: boolean, total: number): number {
  if (!total) return 0;
  if (!running) return total;
  if (!job || job.status === "queued") return 0;
  if (job.stage && job.stage !== "extract") return total;
  const share = ((job.percent ?? 0) - EXTRACT_FROM) / (EXTRACT_TO - EXTRACT_FROM);
  return Math.min(total, Math.max(1, Math.ceil(share * total)));
}

/** CSS that shows just one box of a page picture inside an element (the box is in fractions of the page). */
export function cropStyle([x, y, w, h]: [number, number, number, number], page: Pick<PageLayout, "width" | "height">) {
  const width = Math.max(w, 0.01);
  const height = Math.max(h, 0.01);
  const at = (start: number, size: number) => (size >= 1 ? 0 : (start / (1 - size)) * 100);
  return {
    aspectRatio: `${width * page.width} / ${height * page.height}`,
    "--ar": (width * page.width) / (height * page.height),
    backgroundSize: `${100 / width}% ${100 / height}%`,
    backgroundPosition: `${at(x, width)}% ${at(y, height)}%`,
  };
}
