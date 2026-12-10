import { beforeEach, describe, expect, it } from "vitest";
import { noteTutorAsked, resetTutorUsage, tutorUsedSince } from "../tutor/usage";

describe("tutor used before a quiz attempt", () => {
  beforeEach(resetTutorUsage);

  it("is true only when the tutor was asked in the same chapter after the question was shown", () => {
    const shown = 1_000;
    expect(tutorUsedSince("ch-a", shown)).toBe(false);
    noteTutorAsked("ch-a", 900); // before the question appeared
    expect(tutorUsedSince("ch-a", shown)).toBe(false);
    noteTutorAsked("ch-b", 1_200); // another chapter
    expect(tutorUsedSince("ch-a", shown)).toBe(false);
    noteTutorAsked("ch-a", 1_100);
    expect(tutorUsedSince("ch-a", shown)).toBe(true);
    expect(tutorUsedSince("ch-a", 1_101)).toBe(false); // the next question starts clean
  });
});
