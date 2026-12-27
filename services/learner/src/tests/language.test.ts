import { describe, expect, it, vi } from "vitest";
import en from "../i18n/en.json";
import hi from "../i18n/hi.json";
import kn from "../i18n/kn.json";
import te from "../i18n/te.json";
import { loadLang, setLang, subjectName, t } from "../i18n";
import { db, getProfile, updateProfile } from "../db/db";
import { addedLanguages, availableLanguages, inLanguage, readingLanguage, wantedLanguage, type ChapterText, type LanguageFile } from "../lib/chapterLanguage";
import { titleOf } from "../lib/library";
import type { ClassChapter, Manifest } from "../lib/types";

const holes = (s: string) => (s.match(/\{\w+\}/g) ?? []).sort();

describe("the app's words", () => {
  it.each([["hi", hi], ["te", te], ["kn", kn]] as const)("%s has every phrase with the same blanks", (_, dict) => {
    // Keys that start with "_" are notes to whoever edits the file.
    const words = (d: object) => Object.keys(d).filter((k) => !k.startsWith("_")).sort();
    const other = dict as Record<string, string>;
    expect(words(other)).toEqual(words(en));
    for (const key of words(en)) expect([key, holes(other[key])]).toEqual([key, holes((en as Record<string, string>)[key])]);
  });

  it("fetches Telugu when it is chosen", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => new Response(JSON.stringify(te))));
    await loadLang("te");
    vi.unstubAllGlobals();
    setLang("te");
    expect(t("common.back")).toBe((te as Record<string, string>)["common.back"]);
    expect(subjectName("Science")).toBe("సైన్స్");
    expect(subjectName("Robotics")).toBe("Robotics");
    setLang("en");
  });
});

describe("the language a chapter opens in", () => {
  it("follows the app language, then English, then the class language", () => {
    expect(readingLanguage(["en", "hi", "te"], "te", "hi")).toBe("te");
    expect(readingLanguage(["en", "hi"], "kn", "hi")).toBe("en");
    expect(readingLanguage(["hi"], "kn", "hi")).toBe("hi");
    expect(wantedLanguage("class", "en", "hi")).toBe("hi");
    expect(wantedLanguage("te", "en", "hi")).toBe("te");
    expect(wantedLanguage(undefined, "kn", "hi")).toBe("kn");
  });

  it("lists what the chapter has", () => {
    const manifest = { files: [{ path: "media/lang.te.json" }, { path: "media/lang.kn.json" }, { path: "media/lesson.te.json" }] } as Manifest;
    expect(addedLanguages(manifest)).toEqual(["te", "kn"]);
    const content = { targetLanguage: "hi", english: {} } as ChapterText["content"];
    expect(availableLanguages(content, ["te"])).toEqual(["en", "hi", "te"]);
    expect(availableLanguages({ ...content, english: undefined }, [])).toEqual(["hi"]);
  });

  it("shows an added language with the same ids", () => {
    const text = {
      content: {
        chapterId: "c", targetLanguage: "hi", title: { source: "Magnets", target: "चुंबक" },
        paragraphs: [{ id: "p001", kind: "text", sentences: [{ id: "p001.s01", source: "A magnet pulls.", standard: "चुंबक खींचता है।", simple: "खींचता है।" }] }],
      },
      glossary: { terms: [{ id: "t1", en: "magnet", localized: "चुंबक", definition: "d" }] },
      study: { summary: { text: "सार", keyPoints: [] }, flashcards: [{ id: "f1", front: "क", back: "ख" }], quiz: [{ id: "q1", stem: "प्र", hint: "", explanation: "", correct: "b", options: [{ id: "a", text: "1" }, { id: "b", text: "2" }] }] },
      mindmap: { nodes: [{ id: "n1", label: "चुंबक" }] },
      qa: { items: [] },
    } as unknown as ChapterText;
    const file = {
      language: "te", title: "అయస్కాంతాలు",
      content: { sentences: [{ id: "p001.s01", standard: "అయస్కాంతం లాగుతుంది.", simple: "లాగుతుంది." }] },
      study: { summary: { text: "సారాంశం" }, flashcards: [{ id: "f1", front: "ఒకటి", back: "రెండు" }], quiz: [{ id: "q1", stem: "ప్రశ్న", hint: "", explanation: "", options: [{ id: "a", text: "ఒకటి" }, { id: "b", text: "రెండు" }] }] },
      glossary: { terms: [{ id: "t1", localized: "అయస్కాంతం", definition: "అర్థం" }] },
      mindmap: { nodes: [{ id: "n1", label: "అయస్కాంతం" }] },
      qa: { items: [] },
    } as unknown as LanguageFile;
    const out = inLanguage(text, "te", file);
    expect(out.content.targetLanguage).toBe("te");
    expect(out.content.title).toEqual({ source: "Magnets", target: "అయస్కాంతాలు" });
    expect(out.content.paragraphs[0].sentences[0]).toMatchObject({ id: "p001.s01", source: "A magnet pulls.", standard: "అయస్కాంతం లాగుతుంది." });
    expect(out.study.quiz[0]).toMatchObject({ id: "q1", stem: "ప్రశ్న", correct: "b" });
    expect(out.study.quiz[0].options.map((o) => o.text)).toEqual(["ఒకటి", "రెండు"]);
    expect(out.glossary.terms[0]).toMatchObject({ en: "magnet", localized: "అయస్కాంతం" });
    expect(out.mindmap.nodes[0].label).toBe("అయస్కాంతం");
    // The class language is the chapter itself.
    expect(inLanguage(text, "hi")).toBe(text);
  });

  it("takes a chapter's title from the class list", () => {
    const chapter = { title: "Magnets", languages: [{ language: "te", title: "అయస్కాంతాలు" }] } as ClassChapter;
    expect(titleOf(chapter, "te")).toBe("అయస్కాంతాలు");
    expect(titleOf(chapter, "kn")).toBe("Magnets");
    expect(titleOf(chapter, "en")).toBe("Magnets");
  });

  it("forgets per-chapter choices when the app language changes", async () => {
    await getProfile();
    await updateProfile({ uiLang: "en" });
    await db.progress.put({ chapterId: "c", opened: true, quizResults: [], flashRatings: {}, savedWords: [], savedAnswers: [], language: "en" });
    await updateProfile({ uiLang: "te" });
    expect((await db.progress.get("c"))?.language).toBeUndefined();
    expect((await db.progress.get("c"))?.opened).toBe(true);
  });
});
