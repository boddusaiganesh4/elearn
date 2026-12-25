// Flashcards, quiz, daily review, mind map, words, summary and Listen mode: each one is done to its end without the
// internet, and what was done is kept (UI-OVERHAUL-PLAN.md phase 5).
import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";

const CH = "how-plants-make-food";
const RIGHT: Record<string, string> = { "पत्तियों के हरे पदार्थ का क्या काम है?": "धूप को पकड़ना", "प्रकाश संश्लेषण मुख्य रूप से कहाँ होता है?": "पत्तियों में" };

test.use({ viewport: { width: 390, height: 844 } });

/** Signed in, with one chapter on the phone, opened once. */
async function start(page: Page) {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/");
  await page.getByLabel("Email address").fill("asha@school.example");
  await page.getByLabel("Password", { exact: true }).fill("green leaves cook sunlight");
  await page.getByRole("button", { name: "Sign in" }).click();
  await page.getByRole("button", { name: "No, keep it on my phone" }).click();
  await page.getByRole("button", { name: "Download", exact: true }).click();
  await expect(page.getByText("Ready. Works without internet.")).toBeVisible({ timeout: 20_000 });
  await go(page, `chapter/${CH}`);
  await expect(page.getByRole("dialog")).toBeVisible(); // the tips of the first visit
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog")).toHaveCount(0);
}

const go = (page: Page, path: string) => page.evaluate((h) => void (location.hash = h), `#/${path}`);
const button = (page: Page, name: string | RegExp) => page.getByRole("button", { name, exact: typeof name === "string" });
const ring = (page: Page) => page.locator(".ring");

interface Saved { flashRatings: Record<string, string>; quizDone?: boolean; quizPlace?: { at: number }; quizResults: { quizId: string; correct: boolean }[] }
const saved = (page: Page) => page.evaluate((id) => new Promise<Saved>((resolve) => {
  const open = indexedDB.open("alp");
  open.onsuccess = () => {
    const get = open.result.transaction("progress").objectStore("progress").get(id);
    get.onsuccess = () => resolve(get.result);
  };
}), CH);

const stem = async (page: Page) => (await page.locator(".quiz-stem").textContent())?.trim() ?? "";
async function answer(page: Page, right: boolean) {
  const good = RIGHT[await stem(page)];
  if (right) await page.getByLabel(good).check();
  else await page.locator(".opt").filter({ hasNotText: good }).first().click();
  await button(page, "Check").click();
}

test("flashcards to the end: the ones to practise again are named, and the ratings are kept", async ({ page, context }) => {
  await start(page);
  await context.setOffline(true);
  await go(page, `chapter/${CH}/cards`);
  await expect(page.locator(".practice-count")).toHaveText("1 of 2");
  // The answer is not in the page before it is asked for. A tap on the card turns it.
  await expect(page.locator(".face-back")).not.toContainText(/./);
  await page.locator(".flip-card").click();
  await expect(page.locator(".face-back")).toContainText(/./);
  await button(page, "Still learning").click();
  await button(page, "Show answer").click();
  await button(page, "I know it").click();
  // The card that was not known comes once more.
  await button(page, "Show answer").click();
  await button(page, "Still learning").click();
  await expect(page.getByText("You know 1 of 2. One needs another look.")).toBeVisible();
  await expect(ring(page)).toContainText("1");
  await expect(page.locator(".list li")).toHaveCount(1);
  expect(Object.values((await saved(page)).flashRatings).sort()).toEqual(["again", "good"]);
  await button(page, "Practise this card").click();
  await button(page, "Show answer").click();
  await button(page, "I know it").click();
  await expect(page.getByText("Every card known")).toBeVisible();
  await button(page, "Next: Quiz").click();
  await expect(page).toHaveURL(/\/quiz$/);
});

test("quiz to the end: a quiz left halfway carries on, the score counts first tries, and every question can be opened", async ({ page, context }) => {
  await start(page);
  await context.setOffline(true);
  await go(page, `chapter/${CH}/quiz`);
  await expect(button(page, "Check")).toBeDisabled();
  await button(page, "Hint").click();
  await expect(page.getByRole("note", { name: "Hint" })).toBeVisible();
  await answer(page, false);
  await expect(page.getByText("Not yet. Look again")).toBeVisible();
  await expect(page.getByText("Correct answer")).toHaveCount(0);
  await button(page, "Try again").click();
  await answer(page, true);
  await expect(page.locator(".result")).toContainText("Right");

  await button(page, "Back to the chapter path").click();
  expect((await saved(page)).quizPlace?.at).toBe(1);
  await go(page, `chapter/${CH}/quiz`);
  await expect(page.getByText("Continuing from question 2.")).toBeVisible();
  // The one before can be looked at, and tried again without changing the score.
  await button(page, "Previous question").click();
  await expect(page.getByText("You answered this")).toBeVisible();
  await button(page, "Try it again").click();
  await page.getByLabel(RIGHT[await stem(page)]).check();
  await expect(page.locator(".opt.is-correct")).toHaveCount(1);
  await button(page, "Back to question 2").click();
  await answer(page, true);
  await button(page, "See how you did").click();

  await expect(ring(page)).toContainText("1");
  await expect(page.getByText("Right on the first try")).toBeVisible();
  const list = page.locator(".practice .list .item");
  await expect(list).toHaveCount(2);
  await list.first().click();
  await expect(page.getByRole("dialog", { name: "Why" })).toBeVisible();
  await page.keyboard.press("Escape");
  const kept = await saved(page);
  expect(kept.quizDone).toBe(true);
  expect(kept.quizPlace).toBeUndefined();
  expect(kept.quizResults.map((x) => x.correct)).toEqual([false, true, true]);
  await button(page, "Practise the one I missed").click();
  await expect(page.locator(".practice-count")).toHaveText("1 of 1");
});

test("daily review to the end with four choices, looking back on the way", async ({ page, context }) => {
  await start(page);
  await go(page, "settings/study");
  const choices = page.getByLabel("Show four choices on cards");
  await choices.click();
  await expect(choices).toBeChecked();
  await context.setOffline(true);
  await go(page, "review");
  await expect(page.locator(".practice-count")).toHaveText("1 of 4");
  // The page fits the phone, so its top bar cannot slide away.
  expect(await page.evaluate(() => document.documentElement.scrollHeight - innerHeight)).toBeLessThanOrEqual(0);
  const end = page.getByRole("heading", { name: "Done for today" });
  let back = false;
  for (let i = 0; i < 12; i++) {
    await expect(button(page, /^(Check|Show answer)$/).or(end)).toBeVisible();
    if (await end.isVisible()) break;
    if (await button(page, "Check").isVisible()) {
      await answer(page, true);
      await button(page, "Next").click();
      continue;
    }
    await button(page, "Show answer").click();
    const four = page.getByRole("group", { name: "How well did you remember?" }).getByRole("button");
    await expect(four).toHaveCount(4);
    await four.last().click();
    if (back) continue;
    // A look at the one before: it is still turned over, and a new choice takes the place of the old one.
    back = true;
    await button(page, "Previous question").click();
    await expect(page.locator(".face-back")).toContainText(/./);
    await expect(four).toHaveCount(4);
    await four.nth(2).click();
  }
  await expect(end).toBeVisible();
  await expect(ring(page)).toBeVisible();
  await button(page, "Back to home").click();
  await expect(page.getByRole("region", { name: "Today" })).toBeVisible();
  expect(Object.keys((await saved(page)).flashRatings)).toHaveLength(2);
  // Nothing is left, and the page says so without a score.
  await go(page, "review");
  await expect(page.getByRole("heading", { name: "Nothing to review right now" })).toBeVisible();
  await expect(ring(page)).toHaveCount(0);
});

test("words, summary and Listen mode without the internet", async ({ page, context }) => {
  await start(page);
  await context.setOffline(true);
  await go(page, `chapter/${CH}/glossary`);
  await button(page, "Saved").click();
  await expect(page.getByText("No saved words yet.")).toBeVisible();
  await button(page, "Show all words").click();
  await page.getByLabel("Search a word").fill("chloro");
  await expect(page.locator(".word")).toHaveCount(1);
  await button(page, "Save chlorophyll").click();
  await expect(button(page, "Save chlorophyll")).toHaveAttribute("aria-pressed", "true");
  await button(page, "Practise my words (1)").click();
  await expect(page.locator(".flip-card")).toContainText("क्लोरोफिल");
  await page.goBack();
  await expect(button(page, "Save chlorophyll")).toHaveAttribute("aria-pressed", "true");

  await go(page, `chapter/${CH}/summary`);
  await button(page, "From the chapter: 2 parts").click();
  await expect(page.getByRole("dialog", { name: "From the chapter" })).toBeVisible();
  await page.keyboard.press("Escape");

  await go(page, `chapter/${CH}/voice`);
  const line = page.locator(".listen-line");
  const first = await line.textContent();
  await button(page, "Next sentence").click();
  await expect(line).not.toHaveText(first ?? "");
  await button(page, "Back a sentence").click();
  await expect(line).toHaveText(first ?? "");
  await button(page, "Quiz by voice").click();
  for (const _ of Object.keys(RIGHT)) {
    await expect(line).toContainText("A.");
    const all = (await line.textContent()) ?? "";
    const q = Object.keys(RIGHT).find((k) => all.includes(k)) as string;
    const letter = /([A-C])\. $/.exec(all.slice(0, all.indexOf(RIGHT[q], q.length)))?.[1] as string;
    await button(page, letter).click();
    await expect(page.locator(".listen-answer")).toContainText("Right");
  }
  await expect(button(page, "Quiz by voice")).toBeVisible();
  expect((await saved(page)).quizResults.map((x) => x.correct)).toEqual([true, true]);
});

test("mind map on a phone: the chosen topic is never under the zoom buttons", async ({ page }) => {
  await start(page);
  await go(page, `chapter/${CH}/map?node=green`);
  await button(page, "Map").click();
  const sel = page.locator(".mmc-node.sel[role=treeitem]");
  await expect(sel).toBeVisible();
  await expect.poll(async () => {
    const a = (await sel.boundingBox())!;
    const b = (await page.locator(".mmc-zoom").boundingBox())!;
    return a.y + a.height <= b.y || a.x + a.width <= b.x;
  }).toBe(true);
});

for (const scheme of ["light", "dark"] as const) {
  test(`practice results and panels have no WCAG AA violations (${scheme})`, async ({ page }) => {
    await page.emulateMedia({ colorScheme: scheme });
    await start(page);
    const scan = async (label: string) => {
      await page.waitForTimeout(150);
      const { violations } = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"]).analyze();
      expect(violations.map((v) => `${label}: ${v.id} ${v.nodes.map((n) => n.target.join(" ")).join(" | ")}`)).toEqual([]);
    };
    await go(page, `chapter/${CH}/cards`);
    await scan("card");
    await button(page, "Show answer").click();
    await scan("card answer");
    await button(page, "Still learning").click();
    for (const choice of ["I know it", "Still learning"]) {
      await button(page, "Show answer").click();
      await button(page, choice).click();
    }
    await expect(ring(page)).toBeVisible();
    await scan("cards end");
    await go(page, `chapter/${CH}/quiz`);
    await answer(page, false);
    await scan("quiz wrong");
    await button(page, "Try again").click();
    await answer(page, false);
    await scan("quiz answer shown");
    await button(page, "Next question").click();
    await answer(page, true);
    await scan("quiz right");
    await button(page, "Previous question").click();
    await scan("quiz earlier");
    await button(page, "Back to question 2").click();
    await button(page, "See how you did").click();
    await scan("quiz end");
    await page.locator(".practice .list .item").first().click();
    await scan("quiz why");
    await page.keyboard.press("Escape");
    await go(page, "review");
    await scan("review");
    await go(page, `chapter/${CH}/voice`);
    await button(page, "Quiz by voice").click();
    await scan("listen quiz");
    await page.locator(".practice-foot button").first().click();
    await scan("listen ask");
    await page.keyboard.press("Escape");
    await go(page, `chapter/${CH}/map`);
    await page.locator(".branch").first().click();
    await scan("map branch");
    await page.goBack();
    await button(page, "Map options").click();
    await scan("map options");
  });
}

test("a class that does not answer at first is asked once more: no wrong \"You are not in a class yet\"", async ({ page }) => {
  // The app asks twice at sign-in, so the first two requests of each kind fail.
  const asked: Record<string, number> = {};
  await page.route(/\/v1\/(me\/classes|classes\/K7M2QX)$/, (route) => {
    const what = new URL(route.request().url()).pathname;
    asked[what] = (asked[what] ?? 0) + 1;
    return asked[what] <= 2 ? route.abort() : route.continue();
  });
  await page.goto("/");
  await page.getByLabel("Email address").fill("asha@school.example");
  await page.getByLabel("Password", { exact: true }).fill("green leaves cook sunlight");
  await button(page, "Sign in").click();
  await button(page, "No, keep it on my phone").click({ timeout: 10_000 });
  await expect(button(page, "Download")).toBeVisible();
  expect(Object.values(asked).filter((n) => n > 2)).toHaveLength(2);
});
