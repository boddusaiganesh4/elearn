// A student with several subjects, textbooks and a second class, on top of the one class of the test server.
import type { Page } from "@playwright/test";

export const CH = "how-plants-make-food";
const chapter = (chapterId: string, title: string, more: object = {}) => ({ chapterId, title, version: 1, manifestUrl: `/class-packs/none/${chapterId}/1/manifest.json`, publishedAt: "2026-12-10T10:00:00Z", clientBytes: 2_400_000, ...more });
const list = (...titles: string[]) => titles.map((title, i) => ({ number: i + 1, title }));
const cls = (classCode: string, subject: string, teacherName: string, more: object = {}) => ({ classCode, name: `Class 10 ${subject}`, subject, grade: 10, section: "A", language: "hi", teacherName, chapters: [], ...more });

const CLASSES = [
  cls("MATH22", "Mathematics", "R. Kumar", {
    textbooks: [
      { id: "maths-10", title: "Mathematics, Class 10", chapters: list("Real numbers", "Patterns in numbers", "Triangles", "Circles") },
      { id: "practice", title: "Practice book", chapters: list("Mixed questions") },
    ],
    chapters: [
      chapter("real-numbers", "Real numbers", { textbookId: "maths-10", number: 1 }),
      chapter("mixed-questions", "Mixed questions", { textbookId: "practice", number: 1, announce: true, publishedAt: "2026-12-20T10:00:00Z" }),
    ],
  }),
  cls("ENG222", "English", "A. Thomas"),
  cls("SST222", "Social Science", "M. Das", { chapters: [chapter("rivers-of-india", "Rivers of India", { announce: true })] }),
  cls("BGY222", "Biology", "Mrs. Lakshmi", { grade: 9, section: "B", name: "Class 9 Biology", chapters: [chapter("living-things", "Living things")] }),
];

/** Call before signing in. `science` changes the class of the test server itself. */
export async function bigSchool(page: Page, science: (index: { chapters: Record<string, unknown>[]; textbooks: { chapters: object[] }[] }) => void = () => undefined): Promise<void> {
  await page.route("**/v1/me/classes", async (route) => {
    if (route.request().method() !== "GET") return route.continue();
    const res = await route.fetch();
    const mine = await res.json();
    return route.fulfill({ response: res, json: [...mine, ...CLASSES.map((c) => ({ classCode: c.classCode, name: c.name, language: "hi", role: "student" }))] });
  });
  await page.route(/\/v1\/classes\/[A-Z0-9]{6}$/, async (route) => {
    const code = route.request().url().slice(-6);
    const mine = CLASSES.find((c) => c.classCode === code);
    if (mine) return route.fulfill({ json: mine, headers: { "Access-Control-Allow-Origin": "*" } });
    const res = await route.fetch();
    const index = await res.json();
    index.textbooks[0].chapters.push({ number: 3, title: "Acids and bases" }, { number: 4, title: "Electricity" });
    science(index);
    return route.fulfill({ response: res, json: index });
  });
}
