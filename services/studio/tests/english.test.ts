import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { repoRoot } from "@/lib/repo";
import { applyEnglishRules, editEnglish, englishState, needs } from "@/lib/english";
import type { Draft } from "@/lib/types";
import { goldenDraft } from "./helpers";

/** The golden draft with the English of golden-pack-v4, laid out as draft.english. */
function draftWithEnglish(): Draft {
  const part = (f: string) => JSON.parse(fs.readFileSync(path.join(repoRoot(), "contracts", "fixtures", "golden-pack-v4", f), "utf-8"));
  const d = goldenDraft();
  const [content, study, glossary, mindmap, qa] = ["content.json", "study.json", "glossary.json", "mindmap.json", "qa.json"].map(part);
  d.english = {
    sentences: content.paragraphs.flatMap((p: { kind: string; sentences: { id: string; sourceSimple: string }[] }) =>
      p.kind === "equation" ? [] : p.sentences.map((s) => ({ id: s.id, simple: s.sourceSimple }))),
    ...study.english, glossary: glossary.english.terms, mindmap: mindmap.english.nodes, qa: qa.english.items,
    figures: content.english.figures, equations: content.english.equations,
  };
  return d;
}
const change = (prev: Draft, fn: (d: Draft) => void, made: string[] = []) => {
  const next = structuredClone(prev);
  fn(next);
  return applyEnglishRules(prev, next, made);
};
const checked = () => change(draftWithEnglish(), (d) => { d.english!.checked = true; });

describe("English beside the class language", () => {
  it("is complete for the golden chapter and can then be checked", () => {
    expect([...englishState(draftWithEnglish()).missing]).toEqual([]);
    expect(englishState(checked()).checked).toBe(true);
  });

  it("marks English out of date when its class-language text changes, and unticks the check", () => {
    const after = change(checked(), (d) => { d.study.flashcards[0].back = "बदला हुआ"; });
    expect(after.english!.stale).toEqual(["flashcards:card-photosynthesis"]);
    expect(after.english!.checked).toBeUndefined();
  });

  it("does not mind term markers, sentence translations or a new paragraph link", () => {
    const after = change(checked(), (d) => {
      d.study.summary.text = d.study.summary.text.replace(/\[\[[a-z-]+\|([^\]]*)\]\]/g, "$1");
      d.content.paragraphs[1].sentences[0].simple = "बदला हुआ वाक्य।";
      d.study.flashcards[0].paragraphIds = ["p003"];
    });
    expect(after.english!.checked).toBe(true);
    expect(after.english!.stale).toBeUndefined();
  });

  it("keeps it current when the English is changed with the text", () => {
    const after = change(checked(), (d) => {
      d.study.flashcards[0].back = "बदला हुआ";
      d.english!.flashcards![0].back = "Changed";
    });
    expect(after.english!.stale).toBeUndefined();
  });

  it("accepts out-of-date English when the teacher ticks the box again", () => {
    const stale = change(checked(), (d) => { d.qa.items[0].answer = "नया उत्तर"; });
    const again = change(stale, (d) => { d.english!.checked = true; });
    expect(again.english!.checked).toBe(true);
    expect(again.english!.stale).toBeUndefined();
  });

  it("cannot be checked while something is missing, and drops English of removed items", () => {
    const added = change(checked(), (d) => { d.study.flashcards.push({ id: "new", front: "नया", back: "कार्ड", paragraphIds: ["p002"] }); });
    expect([...englishState(added).missing]).toEqual(["flashcards:new"]);
    expect(change(added, (d) => { d.english!.checked = true; }).english!.checked).toBeUndefined();
    const removed = change(added, (d) => { d.study.flashcards = d.study.flashcards.slice(1); });
    expect(removed.english!.flashcards!.map((c) => c.id)).toEqual(["card-chlorophyll"]);
  });

  it("lets a teacher write a missing entry by hand", () => {
    const d = draftWithEnglish();
    d.english!.quiz = [];
    const quiz = needs(d).find((n) => n.key === "quiz:quiz-where-happens")!;
    editEnglish(d, quiz, (e) => { e.stem = "Where?"; });
    expect(d.english!.quiz![0].options.map((o) => o.id)).toEqual(["a", "b", "c"]);
    expect(englishState(d).missing.has("quiz:quiz-where-happens")).toBe(true); // the options are still empty
  });
});
