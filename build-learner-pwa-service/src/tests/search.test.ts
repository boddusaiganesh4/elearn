import { describe, expect, it } from "vitest";
import { buildIndex, searchParagraphs, searchQA, tokenize } from "../tutor/search";
import { buildAskRequest } from "../api/tutor";
import { readPackFile } from "./helpers";
import type { Content, Qa } from "../lib/types";

const json = <T,>(p: string): T => JSON.parse(new TextDecoder().decode(readPackFile(1, p))) as T;
const index = buildIndex(json<Content>("content.json"), json<Qa>("qa.json"));

describe("offline tutor search", () => {
  it("tokenises Hindi on whitespace and punctuation, keeping combining marks", () => {
    expect(tokenize("क्लोरोफिल क्या है?")).toEqual(["क्लोरोफिल", "क्या", "है"]);
    expect(tokenize("पत्तियाँ हरी क्यों होती हैं।")).toContain("पत्तियाँ");
  });
  it("finds the stored chlorophyll answer for a Hindi question", () => {
    expect(searchQA(index, "क्लोरोफिल क्या है?")?.item.id).toBe("what-is-chlorophyll");
  });
  it("matches other phrasings, including English", () => {
    expect(searchQA(index, "what is photosynthesis")?.item.id).toBe("what-is-photosynthesis");
    expect(searchQA(index, "पत्तियाँ हरी क्यों होती हैं")?.item.id).toBe("what-is-chlorophyll");
  });
  it("does not match on question words alone or unrelated topics", () => {
    expect(searchQA(index, "क्या है")).toBeNull();
    expect(searchQA(index, "हीरा कैसे बनता है")).toBeNull();
  });
  it("finds paragraphs as a fallback", () => {
    expect(searchParagraphs(index, "पत्तियों में क्लोरोफिल")).toContain("p003");
  });
});

describe("ask request", () => {
  it("contains exactly the AskRequest fields and maps source to standard", () => {
    const req = buildAskRequest({ classCode: "K7M2QX", chapterId: "c", chapterVersion: 1, question: "q".repeat(600), mode: "guided_hints", level: "source", turns: [] });
    expect(Object.keys(req).sort()).toEqual(["chapterId", "chapterVersion", "classCode", "mode", "question", "readingLevel"]);
    expect(req.question).toHaveLength(500);
    expect(req.readingLevel).toBe("standard");
  });
  it("keeps only the last 6 turns", () => {
    const turns = Array.from({ length: 9 }, (_, i) => ({ role: "learner" as const, text: `t${i}` }));
    const req = buildAskRequest({ classCode: "K7M2QX", chapterId: "c", chapterVersion: 1, question: "q", mode: "new_to_this", level: "simple", turns });
    expect(req.history).toHaveLength(6);
    expect(req.history?.[0].text).toBe("t3");
  });
});
