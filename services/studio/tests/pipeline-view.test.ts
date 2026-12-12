import { describe, expect, it } from "vitest";
import { cropStyle, pagesRead } from "@/lib/web/pipeline";

describe("pipeline view", () => {
  it("reads pages in step with extraction, all of them once the job has moved on", () => {
    const at = (percent: number, stage = "extract", status: "running" | "queued" = "running") => pagesRead({ stage, percent, status }, true, 18);
    expect(at(0, "extract", "queued")).toBe(0);
    expect(at(1)).toBe(1);
    expect(at(8)).toBe(10);
    expect(at(14)).toBe(18);
    expect(at(40, "translate")).toBe(18);
    expect(pagesRead(undefined, false, 18)).toBe(18);
    expect(pagesRead(undefined, true, 0)).toBe(0);
  });

  it("crops a picture out of its page", () => {
    expect(cropStyle([0.5, 0.25, 0.25, 0.5], { width: 600, height: 800 })).toEqual({
      aspectRatio: "150 / 400",
      "--ar": 0.375,
      backgroundSize: "400% 200%",
      backgroundPosition: `${(0.5 / 0.75) * 100}% 50%`,
    });
    expect(cropStyle([0, 0, 1, 1], { width: 1, height: 1 }).backgroundPosition).toBe("0% 0%");
  });
});
