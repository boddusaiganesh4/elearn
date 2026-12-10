import { describe, expect, it } from "vitest";
import { buildIndex, searchParagraphs, searchQA, tokenize } from "../tutor/search";
import { buildAskRequest } from "../api/tutor";
import { ApiError } from "../api/http";
import { answerQuestion } from "../tutor/answer";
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

describe("answer routing by tutor mode (plan 6.13)", () => {
  const req = (mode: "new_to_this" | "guided_hints" | "check_understanding") =>
    buildAskRequest({ classCode: "K7M2QX", chapterId: "how-plants-make-food", chapterVersion: 1, question: "क्लोरोफिल क्या है?", mode, level: "standard", turns: [] });
  const tutor = { answerId: "01ARZ3NDEKTSV4RRFFQ69G5FAV", grounded: true, answer: "[check] ?", paragraphIds: ["p003"], followUps: [], canEscalate: false };
  let calls = 0;
  const ask = async () => { calls++; return tutor as never; };

  it("uses the stored answer first only when the learner wants an explanation", async () => {
    calls = 0;
    expect((await answerQuestion({ question: "क्लोरोफिल क्या है?", index, online: true, request: req("new_to_this"), ask })).kind).toBe("stored");
    expect(calls).toBe(0);
    for (const mode of ["guided_hints", "check_understanding"] as const) {
      expect((await answerQuestion({ question: "क्लोरोफिल क्या है?", index, online: true, request: req(mode), ask })).kind).toBe("tutor");
    }
    expect(calls).toBe(2);
  });

  it("falls back to the stored answer offline or when the tutor fails", async () => {
    expect((await answerQuestion({ question: "क्लोरोफिल क्या है?", index, online: false, request: req("check_understanding"), ask })).kind).toBe("stored");
    const failing = async () => { throw new ApiError(503, "upstream_unavailable", "Model unavailable"); };
    expect((await answerQuestion({ question: "क्लोरोफिल क्या है?", index, online: true, request: req("guided_hints"), ask: failing as never })).kind).toBe("stored");
  });
});
