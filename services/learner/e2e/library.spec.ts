// Home, Subjects, a subject and a chapter that is not on the phone (UI-OVERHAUL-PLAN.md phase 3), as a student with
// several subjects, textbooks and a second class.
import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import { bigSchool, CH } from "./school";

test.use({ viewport: { width: 412, height: 915 } });

async function start(page: Page, science?: Parameters<typeof bigSchool>[1]) {
  await bigSchool(page, science);
  await page.goto("/");
  await page.getByLabel("Email", { exact: true }).fill("asha@school.example");
  await page.getByLabel("Password", { exact: true }).fill("green leaves cook sunlight");
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page.locator(".rail .subject").first()).toBeVisible();
}

const go = (page: Page, path: string) => page.evaluate((p) => (location.hash = p), path);
const at = (page: Page, hash: string) => expect.poll(() => new URL(page.url()).hash || "#/").toBe(hash);
const main = (page: Page, name: string) => page.getByRole("navigation", { name: "Main" }).getByRole("button", { name });
const today = (page: Page) => page.getByRole("region", { name: "Today" });
/** The chapter Home is about. */
const hero = (page: Page) => page.locator(".hero h2");
const overBar = (page: Page) => page.locator(".over");

/** Downloads the one real chapter from its own page, and closes the tips of the first visit. */
async function download(page: Page) {
  await go(page, `/chapter/${CH}`);
  await expect(page.getByRole("heading", { name: "How plants make food", level: 1 })).toBeVisible();
  await page.getByRole("button", { name: "Download", exact: true }).click();
  await expect(page.getByRole("dialog", { name: "Follow your path" })).toBeVisible({ timeout: 20_000 });
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog")).toHaveCount(0);
}

/** Changes what is stored about the real chapter, as studying it would. */
async function studied(page: Page, change: object) {
  await page.evaluate(([id, more]) => new Promise<void>((resolve, reject) => {
    const open = indexedDB.open("alp");
    open.onsuccess = () => {
      const store = open.result.transaction("progress", "readwrite").objectStore("progress");
      const get = store.get(id as string);
      get.onsuccess = () => {
        const put = store.put({ ...get.result, ...(more as object) });
        put.onsuccess = () => { open.result.close(); resolve(); };
        put.onerror = () => reject(put.error);
      };
    };
  }), [CH, change] as const);
  await page.reload();
}

test("from Home to a chapter in two taps, and Back the same way", async ({ page }) => {
  await start(page);
  await page.locator(".rail").getByRole("button", { name: /Mathematics/ }).click();
  await at(page, "#/subject/MATH22");
  await expect(page.getByRole("heading", { name: "Mathematics", level: 1 })).toBeVisible();
  await page.getByRole("button", { name: /Real numbers/ }).click();
  await at(page, "#/chapter/real-numbers");
  await expect(page.getByRole("heading", { name: "Real numbers", level: 1 })).toBeVisible();
  await overBar(page).getByRole("button", { name: "Back" }).click();
  await at(page, "#/subject/MATH22");
  await overBar(page).getByRole("button", { name: "Back" }).click();
  await at(page, "#/");
  // A new chapter from a teacher is one tap away.
  await today(page).getByRole("button", { name: /^Rivers of India/ }).click();
  await at(page, "#/chapter/rivers-of-india");
  // From a chapter that was opened on Home, its subject is one tap away too.
  await page.getByRole("button", { name: /^Social Science · Chapter 1/ }).click();
  await at(page, "#/subject/SST222");
});

test("Home is about the chapter being studied; looking at another one changes nothing, deleting it does", async ({ page }) => {
  await start(page);
  // Nothing on the phone: the newest chapter from a teacher is offered, and is not named again under Today.
  await expect(hero(page)).toContainText("Mixed questions");
  await expect(page.locator(".hero").getByRole("button", { name: "Download", exact: true })).toBeVisible();
  await expect(today(page)).not.toContainText("Mixed questions");
  await expect(today(page)).toContainText("Rivers of India");
  // The test server does not have this one. There is no old version, so none is promised.
  await page.locator(".hero").getByRole("button", { name: "Download", exact: true }).click();
  await expect(page.locator(".hero").getByRole("alert")).toHaveText("The download did not finish. Check your internet and try again.", { timeout: 20_000 });
  await expect(page.locator(".hero").getByRole("button", { name: "Download", exact: true })).toBeEnabled();
  await download(page);
  await go(page, "/");
  await expect(hero(page)).toContainText("How plants make food");
  await expect(page.locator(".stages li")).toHaveCount(4);
  await expect(page.locator(".hero").getByRole("button", { name: /^Continue: Read/ })).toBeVisible();
  await go(page, "/chapter/rivers-of-india");
  await expect(page.getByRole("heading", { name: "Rivers of India", level: 1 })).toBeVisible();
  await go(page, "/");
  await expect(hero(page)).toContainText("How plants make food");
  // Deleted: Home offers a chapter again.
  await page.getByRole("button", { name: "More for How plants make food" }).click();
  await page.getByRole("dialog").getByRole("button", { name: /^Delete from this phone/ }).click();
  await page.getByRole("dialog", { name: "Delete this chapter?" }).getByRole("button", { name: "Delete from this phone" }).click();
  await expect(hero(page)).not.toContainText("How plants make food");
  await expect(page.locator(".hero").getByRole("button", { name: "Download", exact: true })).toBeVisible();
});

test("downloaded but not opened yet, it says Ready and Start", async ({ page }) => {
  await start(page);
  await download(page);
  await go(page, "/");
  await expect(hero(page)).toContainText("How plants make food");
  await studied(page, { opened: false });
  await expect(page.locator(".hero")).toContainText("Ready. Works without internet.");
  await expect(page.locator(".stages")).toHaveCount(0);
  await page.locator(".hero").getByRole("button", { name: "Start", exact: true }).click();
  await at(page, `#/chapter/${CH}`);
  await expect(page.getByRole("heading", { name: "Your path" })).toBeVisible();
});

test("a chapter with every step done is under Finished, and Home says Practise again", async ({ page }) => {
  await start(page);
  await download(page);
  await studied(page, { mapSeen: ["a", "b"], flashRatings: { "card-chlorophyll": "good" } });
  await go(page, "/subject/K7M2QX");
  const card = page.getByRole("region", { name: "Study now" }).getByRole("button", { name: /How plants make food/ });
  await expect(card).toContainText("1 of 4 steps done");
  await studied(page, { flashRatings: { "card-chlorophyll": "good", "card-photosynthesis": "good" }, quizDone: true, seen: ["p001", "p002", "p003", "p004", "p005"] });
  await expect(page.getByRole("region", { name: "Finished" })).toContainText("How plants make food");
  await expect(page.getByRole("region", { name: "Finished" })).toContainText("1 of 1 chapters");
  await expect(page.getByRole("region", { name: "Study now" })).toHaveCount(0);
  await main(page, "Subjects").click();
  await expect(page.locator(".subject", { hasText: "Science" }).filter({ hasNotText: "Social" })).toContainText("1 of 1 chapter done");
  await main(page, "Home").click();
  await page.locator(".hero").getByRole("button", { name: "Practise again" }).click();
  await at(page, `#/chapter/${CH}/cards`);
});

test("textbooks and classes are switches on one page: they add nothing to the way back", async ({ page }) => {
  await start(page);
  await main(page, "Subjects").click();
  // Home names Mathematics too, and stays on screen until Subjects is drawn.
  await expect(page.getByRole("heading", { name: "Subjects", level: 1 })).toBeVisible();
  await page.getByRole("button", { name: /Mathematics/ }).click();
  await page.getByRole("button", { name: "Practice book" }).click();
  await at(page, "#/book/MATH22/practice");
  await expect(page.getByRole("button", { name: /Mixed questions/ })).toBeVisible();
  await expect(page.getByRole("button", { name: /Real numbers/ })).toHaveCount(0);
  // A chapter of the second textbook leads back to that textbook.
  await page.getByRole("button", { name: /Mixed questions/ }).click();
  await page.getByRole("button", { name: /^Mathematics · Chapter 1/ }).click();
  await at(page, "#/book/MATH22/practice");
  await overBar(page).getByRole("button", { name: "Back" }).click();
  await at(page, "#/subjects");
  await page.getByRole("button", { name: "Class 9 – B" }).click();
  await expect(page.locator(".subject")).toHaveCount(1);
  await expect(page.locator(".subject")).toContainText("Biology");
  await page.goBack();
  await at(page, "#/");
});

test("chapters that are not there yet: the rest of the book, an empty subject, and no internet", async ({ page, context }) => {
  await start(page);
  await go(page, "/subject/K7M2QX");
  const more = page.getByRole("button", { name: /^3 more chapters/ });
  await expect(more).toContainText("Mrs. Lakshmi adds them");
  await expect(page.getByText("Electricity")).toHaveCount(0);
  await more.click();
  await expect(more).toHaveAttribute("aria-expanded", "true");
  await expect(page.getByText("Electricity")).toBeVisible();
  await more.click();
  await expect(page.getByText("Electricity")).toHaveCount(0);
  await go(page, "/subject/ENG222");
  await expect(page.getByRole("heading", { name: "No chapters yet" })).toBeVisible();
  await expect(page.getByText("When A. Thomas adds one, it appears here and on Home.")).toBeVisible();
  await context.setOffline(true);
  await go(page, "/chapter/rivers-of-india");
  await expect(page.locator(".hero")).toContainText("Connect to the internet once to download this chapter.");
  await expect(page.getByRole("button", { name: "Download", exact: true })).toBeDisabled();
});

test("the class codes are under You, Account", async ({ page, context }) => {
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  await start(page);
  await go(page, "/settings/account");
  await expect(page.getByText("Code: MATH22")).toBeVisible();
  await page.getByRole("button", { name: "Copy class code K7M2QX" }).click();
  await expect(page.getByText("Class code copied")).toBeVisible();
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe("K7M2QX");
});

test("the bar over a scene: see-through at the top, the subject's colour while it moves, then the page's own", async ({ page }) => {
  await page.setViewportSize({ width: 412, height: 600 });
  await start(page);
  await go(page, "/chapter/rivers-of-india");
  const over = overBar(page);
  await expect(over).toHaveAttribute("data-place", "top");
  await expect(page.getByRole("heading", { name: "Rivers of India", level: 1 })).toBeVisible();
  await expect.poll(() => page.evaluate(() => document.documentElement.dataset.move)).toBeUndefined();
  await page.evaluate(() => window.scrollTo(0, 90));
  await expect(over).toHaveAttribute("data-place", "moved");
  await expect(over.locator(".over-title")).toHaveCSS("opacity", "1");
  // The arrow stays where it was, and works.
  await over.getByRole("button", { name: "Back" }).click();
  await at(page, "#/");
  await expect.poll(() => page.evaluate(() => document.documentElement.dataset.move)).toBeUndefined();
  await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
  await expect(over).toHaveAttribute("data-place", "past");
});

test("no page is wider than the screen, from a small phone with the largest text to a large monitor", async ({ page }) => {
  await start(page);
  await download(page);
  for (const [width, height, size] of [[320, 640, "3"], [360, 740, "3"], [412, 915, ""], [700, 1000, ""], [840, 700, ""], [1280, 850, ""], [2560, 1440, ""]] as const) {
    await page.setViewportSize({ width, height });
    for (const path of ["/", "/subjects", "/subjects/9-b", "/subject/K7M2QX", "/subject/MATH22", "/subject/ENG222", "/chapter/rivers-of-india", "/settings/account"]) {
      await go(page, path);
      if (size) await page.evaluate((s) => (document.documentElement.dataset.textSize = s), size);
      await page.waitForTimeout(120);
      const over = await page.evaluate(() => {
        // A word cut off by its own box is as bad as a page that is too wide.
        const cut = [...document.querySelectorAll<HTMLElement>("#main button b, #main h1, #main h2, #main .seg-btn")].filter((e) => e.scrollWidth > e.clientWidth + 1 && e.clientWidth > 0 && getComputedStyle(e).display !== "inline");
        return [document.documentElement.scrollWidth - innerWidth, ...cut.map((e) => e.textContent)].filter((x) => typeof x === "string" || x > 0);
      });
      expect(over, `${path} at ${width}`).toEqual([]);
    }
  }
});

for (const scheme of ["light", "dark"] as const) {
  test(`axe: the library's pages in every state (${scheme})`, async ({ page }) => {
    await page.emulateMedia({ colorScheme: scheme });
    await start(page);
    const scan = async (label: string) => {
      await page.waitForFunction(() => document.getAnimations().every((a) => a.playState !== "running" || a.effect?.getTiming().iterations === Infinity || a.timeline !== document.timeline));
      const res = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag22aa"]).analyze();
      const bad = res.violations.filter((v) => v.impact === "serious" || v.impact === "critical");
      expect(bad.map((v) => `${label}: ${v.id} ${v.nodes.map((n) => n.target.join(" ")).join(" | ")}`)).toEqual([]);
    };
    await scan("home, nothing downloaded");
    await go(page, "/chapter/rivers-of-india");
    await expect(page.getByRole("heading", { name: "Rivers of India", level: 1 })).toBeVisible();
    await scan("not downloaded");
    await download(page);
    for (const path of ["/", "/subjects", "/subject/K7M2QX", "/subject/MATH22", "/subject/ENG222", "/settings/account"]) {
      await go(page, path);
      await page.waitForTimeout(400);
      if (path === "/subject/K7M2QX") await page.getByRole("button", { name: /more chapters/ }).click();
      await scan(path);
    }
  });
}
