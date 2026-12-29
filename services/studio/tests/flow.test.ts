import { describe, expect, it } from "vitest";
import { canView, currentView, stepsDone, viewOf } from "@/lib/web/flow";
import type { ChapterProject } from "@/lib/types";

const at = (status: ChapterProject["status"], extra: Partial<ChapterProject> = {}) =>
  ({ status, draftRevision: 1, ...extra }) as ChapterProject;

describe("the chapter's steps on the website", () => {
  it("opens where the chapter is", () => {
    expect(currentView(at("created"))).toBe("sources");
    expect(currentView(at("drafting"))).toBe("draft");
    expect(currentView(at("in_review"))).toBe("review");
    expect(currentView(at("approved"))).toBe("build");
    expect(currentView(at("built"))).toBe("preview");
    expect(currentView(at("published"))).toBe("live");
  });

  it("goes back to the step that failed", () => {
    expect(currentView(at("failed", { job: { jobId: "j", kind: "build", status: "failed", stage: "audio", percent: 4 } }))).toBe("build");
    expect(currentView(at("failed", { job: { jobId: "j", kind: "draft", status: "failed", stage: "extract", percent: 1 } }))).toBe("sources");
  });

  it("shows an earlier step when asked, and never one that is not reached yet", () => {
    expect(viewOf("sources", at("in_review"))).toBe("sources");
    expect(viewOf("approve", at("in_review"))).toBe("approve");
    expect(viewOf("publish", at("in_review"))).toBe("review");
    expect(viewOf("review", at("published"))).toBe("review");
    expect(viewOf("review", at("drafting"))).toBe("draft");
    expect(viewOf("nonsense", at("built"))).toBe("preview");
    expect(canView("review", at("sources_added"))).toBe(false);
  });

  it("counts the steps behind it", () => {
    expect(stepsDone(at("sources_added"))).toBe(0);
    expect(stepsDone(at("in_review"))).toBe(2);
    expect(stepsDone(at("approved"))).toBe(4);
    expect(stepsDone(at("published"))).toBe(7);
  });
});
