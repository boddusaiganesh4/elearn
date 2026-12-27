import { readFileSync } from "node:fs";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { loadLang, setLang, type Lang } from "../i18n";
import type { AudioIndex, Content, Manifest } from "../lib/types";
import { findPlace, parseCommand, plainWords } from "../voice/commands";
import { byRules, isNo, isYes, wantsChange } from "../voice/intent";
import { chapterLines, hasLessonIn, lessonFile } from "../voice/lesson";
import { nativeNumber } from "../voice/native";

beforeAll(async () => {
  // Telugu and Kannada are fetched as files in the app; here they are read from the disk.
  vi.stubGlobal("fetch", async (url: string) => {
    const code = url.includes("kn") ? "kn" : "te";
    return { json: async () => JSON.parse(readFileSync(`src/i18n/${code}.json`, "utf8")) as unknown };
  });
  await loadLang("te");
  await loadLang("kn");
  vi.unstubAllGlobals();
});
afterAll(() => setLang("en"));

const inLang = <T,>(lang: Lang, run: () => T): T => {
  setLang(lang);
  return run();
};
const home = { mode: "subjects" as const, playing: false, lesson: false, waiting: false };
const lesson = { mode: "player" as const, playing: true, lesson: true, waiting: false };

describe("commands in the app language", () => {
  it("keeps the vowel signs of Indian scripts", () => {
    expect(plainWords("अगला भाग।")).toBe("अगला भाग");
    expect(plainWords("తర్వాతి భాగం!")).toBe("తర్వాతి భాగం");
    expect(plainWords("ಮುಂದಿನ ಭಾಗ?")).toBe("ಮುಂದಿನ ಭಾಗ");
  });

  it.each([
    ["hi", "विषय खोलो", "subjects"],
    ["hi", "ट्यूटर खोलो", "tutor"],
    ["hi", "वापस जाओ", "back"],
    ["te", "సబ్జెక్టులు తెరువు", "subjects"],
    ["te", "ట్యూటర్ తెరువు", "tutor"],
    ["te", "వెనక్కి వెళ్ళు", "back"],
    ["kn", "ವಿಷಯಗಳು ತೆರೆಯಿರಿ", "subjects"],
    ["kn", "ಟ್ಯೂಟರ್ ತೆರೆಯಿರಿ", "tutor"],
    ["kn", "ಹಿಂದೆ ಹೋಗಿ", "back"],
  ] as const)("%s: %s", (lang, said, want) => {
    expect(inLang(lang, () => parseCommand(said, home))?.do).toBe(want);
  });

  it.each([
    ["hi", "अगला भाग", "nextTopic"],
    ["hi", "मुझे समझ नहीं आया", "explain"],
    ["hi", "रुको", "pause"],
    ["te", "తర్వాతి భాగం", "nextTopic"],
    ["te", "నాకు అర్థం కాలేదు", "explain"],
    ["te", "ఆపు", "pause"],
    ["kn", "ಮುಂದಿನ ಭಾಗ", "nextTopic"],
    ["kn", "ನನಗೆ ಅರ್ಥವಾಗಲಿಲ್ಲ", "explain"],
    ["kn", "ನಿಲ್ಲಿಸಿ", "pause"],
  ] as const)("%s, in a lesson: %s", (lang, said, want) => {
    expect(inLang(lang, () => parseCommand(said, lesson))?.do).toBe(want);
  });

  it("still understands English in every language, which is what the buttons send", () => {
    for (const lang of ["hi", "te", "kn"] as const) {
      expect(inLang(lang, () => parseCommand("open subjects", home))?.do).toBe("subjects");
      expect(inLang(lang, () => parseCommand("next topic", lesson))?.do).toBe("nextTopic");
    }
  });

  it("finds a chapter by its number or by either of its names", () => {
    const subjects = [{ name: "సైన్స్", also: ["Science"], chapters: [{ n: 1, title: "ఆహారం", also: ["Food"] }, { n: 4, title: "అయస్కాంతాలతో అన్వేషణ", also: ["Exploring Magnets"] }] }];
    expect(inLang("te", () => findPlace("పాఠం నాలుగు తెరువు", subjects, 0))).toMatchObject({ subject: 0, chapter: 1 });
    expect(inLang("te", () => findPlace("అయస్కాంతాలతో అన్వేషణ తెరువు", subjects, 0))).toMatchObject({ subject: 0, chapter: 1 });
    expect(inLang("te", () => findPlace("open exploring magnets", subjects, 0))).toMatchObject({ subject: 0, chapter: 1, name: "అయస్కాంతాలతో అన్వేషణ" });
    expect(inLang("hi", () => [nativeNumber("४"), nativeNumber("चार"), nativeNumber("4वां")])).toEqual([4, 4, 4]);
  });
});

describe("yes, no and messages in the app language", () => {
  it.each([
    ["hi", "हाँ भेज दो", "नहीं", "इसे बदलो"],
    ["te", "అవును పంపు", "వద్దు", "మార్చు"],
    ["kn", "ಹೌದು ಕಳುಹಿಸಿ", "ಬೇಡ", "ಬದಲಿಸಿ"],
  ] as const)("%s", (lang, yes, no, change) => {
    inLang(lang, () => {
      expect([isYes(yes), isNo(yes)]).toEqual([true, false]);
      expect([isYes(no), isNo(no)]).toEqual([false, true]);
      expect(wantsChange(change)).toBe(true);
      expect(isYes("yes")).toBe(true);
    });
  });

  it.each([
    ["hi", "मेरे टीचर को बताओ कि मुझे चुंबक समझ नहीं आया", "मुझे चुंबक समझ नहीं आया"],
    ["te", "టీచర్‌కు చెప్పు నాకు అయస్కాంతాలు అర్థం కాలేదు", "నాకు అయస్కాంతాలు అర్థం కాలేదు"],
    ["kn", "ಶಿಕ್ಷಕರಿಗೆ ಹೇಳಿ ನನಗೆ ಆಯಸ್ಕಾಂತ ಅರ್ಥವಾಗಲಿಲ್ಲ", "ನನಗೆ ಆಯಸ್ಕಾಂತ ಅರ್ಥವಾಗಲಿಲ್ಲ"],
  ] as const)("%s: a message for the teacher", (lang, said, message) => {
    const found = inLang(lang, () => byRules(said));
    expect(found?.intent).toBe("message");
    expect(found?.message).toContain(message);
  });

  it("asks for replies", () => {
    expect(inLang("hi", () => byRules("क्या टीचर का जवाब आया"))?.intent).toBe("replies");
    expect(inLang("te", () => byRules("టీచర్ జవాబిచ్చారా"))?.intent).toBe("replies");
    expect(inLang("kn", () => byRules("ಶಿಕ್ಷಕರು ಉತ್ತರಿಸಿದ್ದಾರೆಯೇ"))?.intent).toBe("replies");
  });
});

describe("what is heard follows the language", () => {
  const manifest = { files: [{ path: "media/lesson.json" }, { path: "media/lesson.te.json" }] } as unknown as Manifest;

  it("has a lesson file for each language", () => {
    expect([lessonFile("en"), lessonFile("te")]).toEqual(["media/lesson.json", "media/lesson.te.json"]);
    expect([hasLessonIn(manifest, "en"), hasLessonIn(manifest, "te"), hasLessonIn(manifest, "kn")]).toEqual([true, true, false]);
  });

  it("reads the chapter text of the chosen language, with recordings only for the class language", () => {
    const content = {
      targetLanguage: "hi",
      title: { source: "Magnets", target: "चुंबक" },
      paragraphs: [{ id: "p1", sentences: [{ id: "s1", source: "Magnets attract iron.", standard: "चुंबक लोहे को खींचता है।", simple: "चुंबक लोहा खींचता है।" }] }],
    } as unknown as Content;
    const audio = { tracks: [{ sentenceId: "s1", level: "standard", file: "audio/s1.ogg", durationMs: 2000 }] } as unknown as AudioIndex;
    expect(chapterLines(content, "standard", audio, "hi")[0]).toMatchObject({ text: "चुंबक लोहे को खींचता है।", file: "audio/s1.ogg" });
    expect(chapterLines(content, "standard", audio)[0]).toMatchObject({ text: "Magnets attract iron.", file: undefined });
  });
});
