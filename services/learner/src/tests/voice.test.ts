import { describe, expect, it, vi } from "vitest";
import { voiceBack, voiceOpened } from "../voice/back";
import { SOUND } from "../voice/sounds";
import type { PackRow } from "../db/db";
import { chaptersOf } from "../voice/chapters";
import { findPlace, parseCommand, type Where } from "../voice/commands";
import { byRules, isNo, isYes, tidyMessage } from "../voice/intent";
import { chapterLines, fromLesson, guessSeconds, type LessonFile } from "../voice/lesson";
import { guessLevels, levelsOf } from "../voice/levels";
import { wordAt } from "../voice/speak";
import type { AudioIndex, Content } from "../lib/types";
import { fixtureJson } from "./helpers";

// The same sentences as platform/tutor-gateway/tests/test_intent.py: the app and the server must agree.
describe("what a student says to the tutor", () => {
  it.each(["What is a magnet?", "Tell me about the two poles", "Why do leaves look green", "Can you explain the answer again", "Which message does the chapter give?", "Does a magnet stop working when it is hot?", "what is the end of a magnet called"])("question: %s", (text) => {
    expect(byRules(text)?.intent).toBe("question");
  });
  it.each([
    ["Tell my teacher that I did not understand page four.", "I did not understand page four."],
    ["tell my teacher I will be late", "I will be late"],
    ["Please ask my teacher why the compass moved", "Why the compass moved"],
    ["Send a message to my teacher: can we do the experiment again?", "Can we do the experiment again?"],
    ["message ma'am that the audio stopped", "The audio stopped"],
    ["let my teacher know I finished", "I finished"],
    ["Can you tell Priya Menon that I liked the lesson", "I liked the lesson"],
    ["tell my science teacher the page is wrong", "The page is wrong"],
    ["Message my teacher", undefined],
    ["send this to my teacher", undefined],
    ["I want to send a message to my teacher.", undefined],
  ])("message: %s", (text, message) => {
    expect(byRules(text)).toEqual(message ? { intent: "message", message } : { intent: "message" });
  });
  it.each(["Any replies?", "Did my teacher reply?", "has my teacher replied yet", "Did ma'am answer my question?", "are there any messages from my teacher", "read my replies", "what did my teacher say?", "Do I have any new messages"])("replies: %s", (text) => {
    expect(byRules(text)?.intent).toBe("replies");
  });
  it.each(["Close tutor", "close the tutor please", "exit", "Goodbye.", "ok, that's all", "go back to the lesson", "stop"])("leaving: %s", (text) => {
    expect(byRules(text)?.intent).toBe("leave");
  });
  it("is not sure about other sentences on the teacher", () => {
    expect(byRules("I think my teacher should hear that I am stuck on page four")).toBeNull();
  });
  it("keeps a message to 500 letters and sends nothing for filler words", () => {
    expect(tidyMessage("that ")).toBeUndefined();
    expect(tidyMessage("a".repeat(900))).toHaveLength(500);
  });
  it("sends only after a clear yes", () => {
    for (const text of ["yes", "Yes, send it", "yes please", "OK", "send it", "yeah yes"]) expect(isYes(text), text).toBe(true);
    for (const text of ["yes but change it", "yesterday", "no", "not yes", "yes I have a question", "send it later", "ok what is a magnet", ""]) expect(isYes(text), text).toBe(false);
    expect(isNo("No, don't")).toBe(true);
    expect(isNo("north pole")).toBe(false);
  });
});

const at = (over: Partial<Where> = {}): Where => ({ mode: "player", playing: true, lesson: true, waiting: false, ...over });
describe("spoken commands", () => {
  it.each([
    ["I did not understand", "explain"], ["explain that again", "explain"], ["next topic", "nextTopic"], ["go to the previous topic", "previousTopic"], ["which topic is this", "whichTopic"], ["repeat", "repeat"], ["say that again", "repeat"],
    ["Open tutor.", "tutor"], ["any replies", "teacher"], ["open subjects", "subjects"], ["go to the chapters", "chapters"], ["help", "help"], ["what can I say", "help"], ["open the full app", "fullApp"], ["close", "close"], ["go home", "close"],
    ["next chapter", "next"], ["next", "next"], ["previous chapter", "previous"], ["go back", "back"], ["start again", "restart"], ["play it from the beginning", "restart"], ["faster", "faster"], ["slow down", "slower"], ["pause", "pause"], ["continue", "continue"], ["carry on", "continue"],
  ])("%s → %s", (text, what) => {
    expect(parseCommand(text, at())?.do).toBe(what);
  });
  it("understands a topic by its number, also as a word or misheard", () => {
    for (const text of ["open topic 2", "topic two", "Topic to", "go to topic number 2"]) expect(parseCommand(text, at()), text).toEqual({ do: "topic", n: 2 });
  });
  it("answers the lesson only while it waits", () => {
    expect(parseCommand("more time", at({ waiting: true }))?.do).toBe("moreTime");
    expect(parseCommand("I am ready", at({ waiting: true }))?.do).toBe("answer");
    expect(parseCommand("wait", at({ waiting: true }))?.do).toBe("moreTime");
    expect(parseCommand("wait", at())?.do).toBe("pause");
  });
  it("has no topics without an audio lesson, and nothing to pause in a list", () => {
    expect(parseCommand("repeat", at({ lesson: false }))?.do).toBe("restart");
    expect(parseCommand("pause", at({ mode: "subjects", playing: false, lesson: false }))).toBeNull();
  });
  it("leaves names of chapters to the search", () => {
    for (const text of ["open exploring magnets", "open mathematics", "play the wonderful world of science", "open chapter 4", "open mindful eating"]) expect(parseCommand(text, at({ mode: "subjects", playing: false, lesson: false })), text).toBeNull();
  });
});

const BOOKS = [
  { name: "Science", chapters: [{ n: 1, title: "The Wonderful World of Science" }, { n: 3, title: "Mindful Eating" }, { n: 4, title: "Exploring Magnets" }] },
  { name: "Mathematics", chapters: [{ n: 1, title: "Patterns in Mathematics" }, { n: 2, title: "Lines and Angles" }] },
  { name: "Social Science", chapters: [{ n: 1, title: "Locating Places on the Earth" }] },
];
describe("finding what a student named", () => {
  it("finds subjects and chapters, also when only part of the name was heard", () => {
    expect(findPlace("open mathematics", BOOKS, 0)).toMatchObject({ subject: 1, score: 1 });
    expect(findPlace("open mathematics", BOOKS, 0)?.chapter).toBeUndefined();
    expect(findPlace("open maths", BOOKS, 0)).toMatchObject({ subject: 1, name: "Mathematics" });
    expect(findPlace("open exploring magnets", BOOKS, 1)).toMatchObject({ subject: 0, chapter: 2 });
    expect(findPlace("play magnet", BOOKS, 1)).toMatchObject({ subject: 0, chapter: 2 });
    expect(findPlace("open social science", BOOKS, 0)).toMatchObject({ subject: 2 });
    expect(findPlace("open science", BOOKS, 1)).toMatchObject({ subject: 0, score: 1 });
  });
  it("opens a chapter by its number in the subject that is open", () => {
    expect(findPlace("open chapter 4", BOOKS, 0)).toMatchObject({ subject: 0, chapter: 2 });
    expect(findPlace("chapter two", BOOKS, 1)).toMatchObject({ subject: 1, chapter: 1 });
    expect(findPlace("open chapter 9", BOOKS, 0)).toBeNull();
  });
  it("finds nothing in other words", () => {
    expect(findPlace("banana umbrella", BOOKS, 0)).toBeNull();
    expect(findPlace("open the", BOOKS, 0)).toBeNull();
  });
});

describe("what is heard in a chapter", () => {
  const content = fixtureJson<Content>("golden-pack-v5/content.json");
  it("reads the book's English, never the class language", () => {
    const lines = chapterLines(content, "standard", fixtureJson<AudioIndex>("golden-pack-v5/audio.json"));
    expect(lines.length).toBeGreaterThan(4);
    expect(lines[0].text).toBe("How plants make food");
    for (const l of lines) expect(l.text).toMatch(/^[^\u0900-\u097f[\]|]+$/);
    // The recorded sentences are in the class language, so the phone's own voice reads the English.
    expect(lines.every((l) => !l.file && l.seconds > 0)).toBe(true);
  });
  it("uses the recorded sentences when the class language is English", () => {
    const english = { ...content, targetLanguage: "en", paragraphs: content.paragraphs.map((p) => ({ ...p, sentences: p.sentences.map((s) => ({ ...s, standard: s.source, simple: s.source })) })) };
    const lines = chapterLines(english, "standard", fixtureJson<AudioIndex>("golden-pack-v5/audio.json"));
    expect(lines[0]).toMatchObject({ file: "audio/p001.s01.standard.opus", seconds: 0.5 });
  });
  it("turns the lesson into parts with two speakers, pauses and an easier explanation", () => {
    const file = fixtureJson<LessonFile>("golden-pack-v5/media/lesson.json");
    const told = fromLesson({ chapterId: "x", version: 5 }, file);
    expect(told.names).toEqual({ teacher: "Priya Menon", student: "Ravi" });
    expect(told.parts.map((p) => p.title)[1]).toBe("What a plant needs");
    expect(told.parts[1].lines.find((l) => l.pause)).toMatchObject({ who: "teacher", pause: 4 });
    expect(told.parts[1].again).toHaveLength(2);
    expect(told.parts.every((p) => p.lines.every((l) => l.file))).toBe(true);
  });
});

describe("how loud a voice is", () => {
  it("follows the sound, 20 values a second", () => {
    const rate = 8000;
    const samples = Float32Array.from({ length: rate }, (_, i) => (i < rate / 2 ? 0 : Math.sin(i / 3)));
    const levels = levelsOf(samples, rate);
    expect(levels).toHaveLength(20);
    expect(levels[2]).toBe(0);
    expect(levels[15]).toBeGreaterThan(0.9);
  });
  it("guesses the same length as the sentence takes", () => {
    expect(guessLevels("A plant makes its own food.", 2)).toHaveLength(40);
    expect(guessSeconds("A plant makes its own food.")).toBeGreaterThan(1);
  });
  it("knows which word is being said", () => {
    expect([0, 1, 2, 7, 8, 40].map((i) => wordAt([0, 2, 8], i))).toEqual([0, 0, 1, 1, 2, 2]);
  });
});

describe("chapters without an audio lesson", () => {
  const base = { classCode: "AAAAAA", name: "6 A Science", subject: "Science", grade: 6, language: "hi" };
  const published = (chapterId: string, number: number, more = {}) => ({ chapterId, title: chapterId, version: 1, manifestUrl: "", publishedAt: "", clientBytes: 1, textbookId: "book", number, ...more });
  const index = {
    ...base,
    textbooks: [{ id: "book", title: "Curiosity", chapters: [1, 2, 3, 4].map((number) => ({ number, title: `Chapter ${number}` })) }],
    chapters: [published("magnets", 4, { audioLesson: true }), published("materials", 2)],
  };

  it("shows every chapter of the book, and only the one with a lesson can be heard", () => {
    const got = chaptersOf(index, []);
    expect(got.map((c) => [c.n, c.title, c.soon])).toEqual([[1, "Chapter 1", true], [2, "materials", true], [3, "Chapter 3", true], [4, "magnets", false]]);
    expect(new Set(got.map((c) => c.id)).size).toBe(4);
  });

  it("knows from the copy on the phone too", () => {
    const pack = { chapterId: "materials", classCode: "AAAAAA", version: 1, manifest: { files: [{ path: "media/lesson.json" }] } } as unknown as PackRow;
    expect(chaptersOf(index, [pack]).filter((c) => !c.soon).map((c) => c.id)).toEqual(["materials", "magnets"]);
  });
});

describe("the phone's Back button on the voice screens", () => {
  it("is taken by the voice screens, also by the press that closes them", () => {
    voiceOpened(() => voiceOpened(null));
    expect(voiceBack()).toBe(true);
    expect(voiceBack()).toBe(false);
  });
});

describe("the small sounds of the voice screens", () => {
  it("let go of the phone's audio when the last one is over", () => {
    let rests = 0;
    const note = { frequency: {}, gain: { setValueAtTime() {}, linearRampToValueAtTime() {}, exponentialRampToValueAtTime() {} }, connect: (to: unknown) => to, start() {}, stop() {} };
    vi.stubGlobal("AudioContext", class {
      currentTime = 0;
      destination = {};
      resume = async () => undefined;
      suspend = async () => void rests++;
      createOscillator = () => note;
      createGain = () => note;
    });
    vi.useFakeTimers();
    SOUND.tune(); // about 1.4 seconds
    SOUND.tick(); // a short one in the middle of it does not cut it off
    vi.advanceTimersByTime(1000);
    expect(rests).toBe(0);
    vi.advanceTimersByTime(1000);
    expect(rests).toBe(1);
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });
});
