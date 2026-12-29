/** The steps a chapter goes through on the website, which one it is at, and which the teacher may look at. */
import type { ChapterProject } from "@/lib/types";

/** The seven steps on the line at the top, then the page a published chapter opens on. */
export const STEPS = ["sources", "draft", "review", "approve", "build", "preview", "publish"] as const;
export const VIEWS = [...STEPS, "live"] as const;
export type View = (typeof VIEWS)[number];

type At = Pick<ChapterProject, "status" | "job" | "draftRevision" | "publishedVersion">;

/** Where the chapter is now. */
export function currentView(c: At): View {
  switch (c.status) {
    case "created": case "sources_added": return "sources";
    case "drafting": return "draft";
    case "draft_ready": case "in_review": return "review";
    case "approved": case "building": return "build";
    case "built": return "preview";
    case "published": return "live";
    default: return c.job?.kind === "build" ? "build" : "sources"; // failed: where it failed
  }
}

/** A draft exists to be read. */
export const hasDraftText = (c: At) => !["created", "sources_added", "drafting"].includes(c.status) && !(c.status === "failed" && c.job?.kind !== "build");

/** The pages that can be opened from where the chapter is now. */
export function canView(view: View, c: At): boolean {
  if (c.status === "drafting") return view === "draft";
  const built = c.status === "built" || c.status === "published";
  switch (view) {
    case "sources": return true;
    case "draft": return false;
    case "review": case "approve": return hasDraftText(c);
    case "build": return hasDraftText(c) && !["draft_ready", "in_review"].includes(c.status);
    case "preview": return built;
    case "publish": return c.status === "built";
    case "live": return c.status === "published";
  }
}

/** What the address asks for, when it can be shown; else where the chapter is. */
export const viewOf = (asked: string, c: At): View => (asked && (VIEWS as readonly string[]).includes(asked) && canView(asked as View, c) ? (asked as View) : currentView(c));

/** How many of the seven steps are behind the chapter. */
export function stepsDone(c: At): number {
  if (c.status === "published") return STEPS.length;
  if (c.status === "built") return STEPS.indexOf("preview");
  return STEPS.indexOf(currentView(c) as (typeof STEPS)[number]);
}
