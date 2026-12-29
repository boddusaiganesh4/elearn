import { describe, expect, it } from "vitest";
import { englishState } from "@/lib/english";
import { madeFrom, sourceLines, translationState } from "@/lib/translations";
import { canType, englishLines, issuesIn, lineValue, sectionOf, setLine } from "@/lib/web/reviewLines";
import type { Draft } from "@/lib/types";
import { draftWithEnglish, goldenLesson } from "./helpers";

/** Telugu as the AI would have written it. */
function withTelugu(d: Draft): Draft {
  const source = sourceLines(d, "te");
  const strings = Object.fromEntries([...source.keys()].map((path) => [path, `te ${path}`]));
  const from = Object.fromEntries([...source].map(([path, english]) => [path, madeFrom(english)]));
  return { ...d, translations: { te: { strings, from } } };
}

describe("the review screen's one rule: every line has a path, the language fills it in", () => {
  it("reads and writes each language where it is stored", () => {
    const d = withTelugu(draftWithEnglish(true));
    const card = d.study.flashcards[0];
    const path = `flashcards/${card.id}/front`;
    expect(lineValue(d, "hi", path)).toBe(card.front);
    expect(lineValue(d, "en", path)).toBe(d.english!.flashcards![0].front);
    expect(lineValue(d, "te", path)).toBe(`te ${path}`);

    for (const code of ["hi", "en", "te"]) setLine(d, code, path, `typed ${code}`);
    expect(d.study.flashcards[0].front).toBe("typed hi");
    expect(d.english!.flashcards![0].front).toBe("typed en");
    expect(d.translations!.te.strings[path]).toBe("typed te");
  });

  it("finds a quiz option and a sentence by their ids", () => {
    const d = draftWithEnglish(true);
    const q = d.study.quiz[0];
    const option = q.options[1];
    setLine(d, "hi", `quiz/${q.id}/options/${option.id}/text`, "नया");
    expect(d.study.quiz[0].options[1].text).toBe("नया");

    const sentence = d.content.paragraphs[0].sentences[0];
    setLine(d, "hi", `sentences/${sentence.id}/simple`, "आसान");
    expect(d.content.paragraphs[0].sentences[0].simple).toBe("आसान");
    setLine(d, "en", `sentences/${sentence.id}/simple`, "Easy.");
    expect(lineValue(d, "en", `sentences/${sentence.id}/simple`)).toBe("Easy.");
    expect(lineValue(d, "en", `sentences/${sentence.id}/standard`)).toBe(sentence.source);
  });

  it("keeps the textbook's title and a term's English word fixed", () => {
    const d = draftWithEnglish(true);
    const term = d.glossary.terms[0];
    expect(canType(d, "en", "title/title")).toBe(false);
    expect(canType(d, "en", `glossary/${term.id}/localized`)).toBe(false);
    expect(canType(d, "en", `glossary/${term.id}/definition`)).toBe(true);
    expect(canType(d, "hi", "title/title")).toBe(true);
    setLine(d, "en", `glossary/${term.id}/localized`, "something else");
    expect(d.glossary.terms[0].en).toBe(term.en);
  });

  it("has English for every line that can be shown beside it", () => {
    const d = draftWithEnglish(true);
    for (const path of englishLines(d).keys()) expect(sectionOf(path), path).toBeDefined();
  });

  it("shows a note on the line it is about, and settles it", () => {
    const d = draftWithEnglish(true);
    const sentence = d.content.paragraphs.find((p) => p.kind === "text")!.sentences[0];
    sentence.status = "flagged";
    const path = `sentences/${sentence.id}/standard`;
    const issue = issuesIn(d, "hi").get(path);
    expect(issue).toBeDefined();
    issue!.fix!(d);
    expect(issuesIn(d, "hi").has(path)).toBe(false);
  });

  it("asks the teacher about a new word until it is accepted", () => {
    const d = draftWithEnglish(true);
    d.glossary.terms[0].status = "proposed";
    const path = `glossary/${d.glossary.terms[0].id}/localized`;
    issuesIn(d, "hi").get(path)!.fix!(d);
    expect(d.glossary.terms[0].status).toBe("locked");
    expect(issuesIn(d, "hi").has(path)).toBe(false);
  });

  it("lists what English and another language still lack", () => {
    const d = withTelugu(draftWithEnglish(true));
    const card = d.study.flashcards[0];
    d.english!.flashcards = d.english!.flashcards!.slice(1);
    expect(englishState(d).missing.has(`flashcards:${card.id}`)).toBe(true);
    expect(issuesIn(d, "en").has(`flashcards/${card.id}/front`)).toBe(true);

    d.translations!.te.strings["summary/text"] = "";
    d.translations!.te.flags = { "title/title": "Check the name." };
    const te = issuesIn(d, "te");
    expect(te.get("summary/text")).toBeDefined();
    expect(te.get("title/title")!.why).toBe("Check the name.");
    te.get("title/title")!.fix!(d);
    expect(translationState(d, "te").flagged.size).toBe(0);
  });

  it("counts the class language's lesson lines as open until they are made", () => {
    const d: Draft = { ...draftWithEnglish(true), lesson: goldenLesson() };
    const path = `lesson/${d.lesson!.topics[0].lines[0].id}/text`;
    expect(issuesIn(d, "hi").has(path)).toBe(true);
    expect(issuesIn(d, "en").has(path)).toBe(false);
  });

  it("writes the audio lesson's English to the lesson and other languages to their lines", () => {
    const d: Draft = { ...draftWithEnglish(true), lesson: goldenLesson() };
    const line = d.lesson!.topics[0].lines[0];
    const path = `lesson/${line.id}/text`;
    setLine(d, "en", path, "Hello, class.");
    setLine(d, "hi", path, "नमस्ते।");
    expect(d.lesson!.topics[0].lines[0].text).toBe("Hello, class.");
    expect(d.translations!.hi.strings[path]).toBe("नमस्ते।");
    expect(lineValue(d, "en", path)).toBe("Hello, class.");
    expect(lineValue(d, "hi", path)).toBe("नमस्ते।");
  });
});
