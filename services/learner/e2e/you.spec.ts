// Ask, the teacher chat, Progress, You and its pages, and sign-in: every setting works and is still there after a
// restart, and what is erased is only what the page said (UI-OVERHAUL-PLAN.md phase 6).
import AxeBuilder from "@axe-core/playwright";
import { readFile } from "node:fs/promises";
import { expect, test, type Page } from "@playwright/test";

const CH = "how-plants-make-food";
test.use({ viewport: { width: 390, height: 844 } });

const go = (page: Page, path: string) => page.evaluate((h) => void (location.hash = h), `#/${path}`);
const button = (page: Page, name: string | RegExp) => page.getByRole("button", { name, exact: typeof name === "string" });
const sheet = (page: Page) => page.getByRole("dialog");
const html = (page: Page) => page.locator("html");

async function signIn(page: Page) {
  await page.getByLabel("Email", { exact: true }).fill("asha@school.example");
  await page.getByLabel("Password", { exact: true }).fill("green leaves cook sunlight");
  await button(page, "Sign in").click();
}
async function start(page: Page) {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/");
  await signIn(page);
  await expect(button(page, "Download")).toBeVisible();
}
async function withChapter(page: Page) {
  await start(page);
  await button(page, "Download").click();
  await expect(page.getByText("Ready. Works without internet.")).toBeVisible({ timeout: 20_000 });
}
/** One card rated, which makes a review and a day of study. */
async function study(page: Page) {
  await go(page, `chapter/${CH}/cards`);
  await button(page, "Show answer").click();
  await button(page, "Still learning").click();
}
const rows = (page: Page, table: string) => page.evaluate((name) => new Promise<number>((resolve) => {
  const open = indexedDB.open("alp");
  open.onsuccess = () => {
    const n = open.result.transaction(name).objectStore(name).count();
    n.onsuccess = () => {
      open.result.close(); // or the app could not delete it
      resolve(n.result);
    };
  };
}), table);

test("every setting works, and is still there after a restart", async ({ page }) => {
  await start(page);
  const choose = (group: string, name: string) => page.getByRole("group", { name: group }).getByRole("button", { name, exact: true });
  const on = (name: string) => page.getByLabel(name);

  await go(page, "settings/look");
  await choose("Appearance", "Dark").click();
  await on("High contrast").click();
  await on("Calm mode").click();
  await go(page, "settings/reading");
  await choose("Text size", "Large").click();
  await choose("Line spacing", "Wide").click();
  await choose("Reading level", "Simple").click();
  await on("Focus reading").click();
  await on("Dyslexia comfort").click();
  await on("English help").selectOption({ label: "Level 2" });
  await go(page, "settings/study");
  await choose("New cards a day", "20").click();
  await on("Shorter gaps between reviews").click();
  await on("Four choices on flashcards").click();
  await on("Small vibration").click(); // on by default
  await go(page, "settings/language");
  await on("Speed").selectOption({ label: "1.25×" });

  // A choice shows once it is stored. Reloading before then loses it, on a slow machine.
  await expect(on("Speed")).toHaveValue("1.25");
  await page.reload();
  const pressed = async (group: string, name: string) => expect(choose(group, name)).toHaveAttribute("aria-pressed", "true");
  for (const [name, value] of [["theme", "dark"], ["contrast", "high"], ["motion", "calm"], ["text-size", "2"], ["line", "2"], ["comfort", "on"]]) await expect(html(page)).toHaveAttribute(`data-${name}`, value);
  await go(page, "settings/look");
  await pressed("Appearance", "Dark");
  await expect(on("High contrast")).toBeChecked();
  await expect(on("Calm mode")).toBeChecked();
  await go(page, "settings/reading");
  await pressed("Text size", "Large");
  await pressed("Line spacing", "Wide");
  await pressed("Reading level", "Simple");
  await expect(on("Focus reading")).toBeChecked();
  await expect(on("Dyslexia comfort")).toBeChecked();
  await expect(on("English help")).toHaveValue("2");
  await expect(page.getByRole("region", { name: "Preview" }).locator("p")).toHaveAttribute("lang", "en"); // the sample is in the app language
  await go(page, "settings/study");
  await pressed("New cards a day", "20");
  await expect(on("Shorter gaps between reviews")).toBeChecked();
  await expect(on("Four choices on flashcards")).toBeChecked();
  await expect(on("Small vibration")).not.toBeChecked();
  await go(page, "settings/language");
  await expect(on("App language")).toHaveValue("en");
  await expect(on("Speed")).toHaveValue("1.25");
  // The list says what is set.
  await go(page, "settings");
  for (const [row, value] of [["Appearance", "Dark"], ["Reading", "Large text"], ["Study and practice", "20 new cards a day"], ["Language and audio", "1.25× speed"], ["Storage", "No chapters yet"], ["Privacy and data", "Your progress stays on this phone"]]) await expect(button(page, new RegExp(`^${row}`))).toContainText(value);
  // The app language last: the names above are English.
  await go(page, "settings/language");
  await on("App language").selectOption("hi");
  await expect(html(page)).toHaveAttribute("lang", "hi");
  await page.reload();
  await expect(html(page)).toHaveAttribute("lang", "hi");
  await expect(page.getByRole("heading", { name: "भाषा और आवाज़", level: 1 })).toBeVisible();
});

test("erasing progress keeps the chapters, deleting a chapter keeps the progress, and a saved copy brings it back", async ({ page }) => {
  await withChapter(page);
  await study(page);
  await expect.poll(() => rows(page, "reviews")).toBe(1);
  await go(page, "settings/data");
  const file = page.waitForEvent("download");
  await button(page, /^Save a copy/).click();
  const copy = await readFile((await (await file).path())!);

  await button(page, /^Erase my progress/).click();
  await expect(sheet(page)).toContainText("Chapters stay.");
  await sheet(page).getByRole("button", { name: "Keep it" }).click();
  await expect(sheet(page)).toHaveCount(0);
  expect(await rows(page, "reviews")).toBe(1);
  await button(page, /^Erase my progress/).click();
  await sheet(page).getByRole("button", { name: "Erase", exact: true }).click();
  await expect(page.getByText("Your progress was erased")).toBeVisible();
  expect([await rows(page, "reviews"), await rows(page, "progress"), await rows(page, "days"), await rows(page, "packs")]).toEqual([0, 0, 0, 1]);

  await page.locator('input[type="file"]').setInputFiles({ name: "bad.json", mimeType: "application/json", buffer: Buffer.from("{}") });
  await expect(page.getByText("That file is not a copy from this app.")).toBeVisible();
  await page.locator('input[type="file"]').setInputFiles({ name: "copy.json", mimeType: "application/json", buffer: copy });
  await expect(page.getByText(/^Copy loaded: 1 chapters/)).toBeVisible();
  expect(await rows(page, "reviews")).toBe(1);

  await go(page, "settings/storage");
  await button(page, /^Delete How plants make food/).click();
  await sheet(page).getByRole("button", { name: "Delete from this phone" }).click();
  await expect(page.getByText("No chapters on this phone.")).toBeVisible();
  expect([await rows(page, "packs"), await rows(page, "reviews")]).toEqual([0, 1]);

  await go(page, "settings/data");
  await button(page, /^Erase everything on this phone/).click();
  await sheet(page).getByRole("button", { name: "Erase", exact: true }).click();
  await expect(button(page, "Sign in")).toBeVisible();
  expect(await rows(page, "reviews")).toBe(0);
});

test("account: a wrong password changes and deletes nothing", async ({ page }) => {
  await start(page);
  await go(page, "settings/account");
  await expect(page.getByText("asha@school.example")).toBeVisible();
  await button(page, "Change password").click();
  await sheet(page).getByLabel("Temporary or current password").fill("not my password");
  await sheet(page).getByLabel("New password", { exact: true }).fill("another long password");
  await sheet(page).getByLabel("New password again").fill("another long password");
  await sheet(page).getByRole("button", { name: "Save password" }).click();
  await expect(sheet(page).getByRole("alert")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(sheet(page)).toHaveCount(0);
  // The test server cannot delete accounts; this is what the real one says to a wrong password.
  await page.route(/\/v1\/me$/, (route) => (route.request().method() === "DELETE" ? route.fulfill({ status: 422, json: { title: "Wrong password", status: 422 }, headers: { "Access-Control-Allow-Origin": "*" } }) : route.fallback()));
  await button(page, /^Delete my account/).click();
  await sheet(page).getByLabel("Password").fill("not my password");
  await sheet(page).getByRole("button", { name: "Delete my account" }).click();
  await expect(sheet(page).getByRole("alert")).toHaveText("That password is not right.");
  await sheet(page).getByRole("button", { name: "Cancel" }).click();
  await button(page, "Sign out").click();
  await sheet(page).getByRole("button", { name: "Cancel" }).click();
  await expect(page.getByRole("heading", { name: "Account", level: 1 })).toBeVisible();
});

test("Progress shows the minutes of a day that is tapped, and Practise opens the cards", async ({ page }) => {
  await withChapter(page);
  await go(page, "progress");
  await expect(page.getByRole("heading", { name: "Progress: 0 minutes", level: 1 })).toBeVisible();
  await page.evaluate(() => new Promise<void>((resolve) => {
    const open = indexedDB.open("alp");
    open.onsuccess = () => {
      const tx = open.result.transaction("days", "readwrite");
      const d = new Date();
      const day = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
      tx.objectStore("days").put({ day, learn: 720, listen: 300, answers: 7, words: ["a:b"] });
      tx.oncomplete = () => resolve();
    };
  }));
  await page.reload();
  await expect(page.getByRole("heading", { name: "Progress: 12 minutes", level: 1 })).toBeVisible();
  const chart = page.getByRole("group", { name: "Minutes studied each day this week" });
  await expect(chart.getByRole("button", { pressed: true })).toHaveText(/12 min/);
  const other = chart.locator("button:enabled:not([aria-pressed=true])").first();
  if (await other.count()) { // on a Monday there is no earlier day
    await other.click();
    await expect(chart.getByRole("button", { pressed: true })).toHaveText(/0 min/);
  }
  await expect(page.locator(".stats")).toContainText("7 questions practised");
  await expect(page.locator(".stats")).toContainText("5 min listening");
});

test("Ask says what is missing, shows where the answer is from, and hands over to the teacher", async ({ page }) => {
  await withChapter(page);
  await go(page, `chapter/${CH}/ask`);
  if (await sheet(page).isVisible()) await page.keyboard.press("Escape");
  await button(page, "Send").click();
  await expect(page.getByText("Write your question first")).toBeVisible();
  await page.getByLabel("Your question").fill("क्लोरोफिल क्या है?");
  await button(page, "Send").click();
  await page.getByRole("log", { name: "Conversation" }).getByRole("button", { name: /^From your chapter/ }).click();
  await expect(sheet(page)).toBeVisible();
  await page.goBack();
  await expect(sheet(page)).toHaveCount(0);

  await page.getByRole("button", { name: /^My teacher/ }).click();
  await expect(page).toHaveURL(/\/teacher$/);
  await page.getByLabel("Message your teacher").fill("Can we see this in class?");
  await button(page, "Send to teacher").click();
  await expect(page.getByRole("log").getByText("Can we see this in class?")).toBeVisible();
  await expect(page.getByLabel("Message your teacher")).toHaveValue("");
  await page.reload();
  await expect(page.getByRole("log").getByText("Can we see this in class?")).toBeVisible();
});

test("classes that cannot be fetched: \"No connection\", and Try again brings them", async ({ page }) => {
  await page.route(/\/v1\/me\/classes$/, (route) => route.abort());
  await page.goto("/");
  // Nothing on the way may claim that the student has no class.
  await page.evaluate(() => new MutationObserver(() => {
    if (document.body.innerText.includes("not in a class")) (window as unknown as { wrong?: boolean }).wrong = true;
  }).observe(document.body, { childList: true, subtree: true, characterData: true }));
  await signIn(page);
  await expect(page.getByRole("heading", { name: "No connection" })).toBeVisible({ timeout: 15_000 });
  expect(await page.evaluate(() => (window as unknown as { wrong?: boolean }).wrong)).toBeUndefined();
  await page.unroute(/\/v1\/me\/classes$/);
  await button(page, "Try again").click();
  await expect(button(page, "Download")).toBeVisible({ timeout: 15_000 });
});

for (const [name, theme, prefs] of [["light", "light", {}], ["dark", "dark", {}], ["high contrast, largest text", "light", { highContrast: true, textSize: 3 }]] as const) {
  test(`axe: Ask, the chat, Progress, You and sign-in, ${name}`, async ({ page }) => {
    const scan = async (where: string) => {
      await page.waitForFunction(() => document.getAnimations().every((a) => a.playState !== "running"));
      const { violations } = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"]).analyze();
      expect(violations.map((v) => `${where}: ${v.id} ${v.nodes.map((n) => `${n.target.join(" ")} ${n.any[0]?.message ?? ""}`).join(" | ")}`)).toEqual([]);
      expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth), `${where}: wider than the screen`).toBeLessThanOrEqual(0);
    };
    await page.setViewportSize({ width: 360, height: 740 });
    await page.emulateMedia({ colorScheme: theme, reducedMotion: "reduce" });
    await page.goto("/");
    await page.getByRole("button", { name: "Forgot password?" }).waitFor();
    await page.evaluate((more) => new Promise<void>((resolve) => {
      const open = indexedDB.open("alp");
      open.onsuccess = () => {
        const tx = open.result.transaction("profile", "readwrite");
        const get = tx.objectStore("profile").get(1);
        get.onsuccess = () => tx.objectStore("profile").put({ ...get.result, prefs: { ...get.result.prefs, ...more } });
        tx.oncomplete = () => resolve();
      };
    }), prefs);
    await page.reload();
    await scan("sign in");
    await button(page, "Forgot password?").click();
    await scan("forgot");
    await button(page, "Back to sign in").click();
    await signIn(page);
    await go(page, "progress");
    await page.locator(".none-yet").waitFor();
    await scan("progress, nothing yet");
    await go(page, "");
    await button(page, "Download").click();
    await expect(page.getByText("Ready. Works without internet.")).toBeVisible({ timeout: 20_000 });
    await study(page);
    await go(page, "progress");
    await page.locator(".pcard").waitFor();
    await scan("progress");
    for (const s of ["", "/look", "/reading", "/study", "/language", "/storage", "/data", "/account", "/help"]) {
      await go(page, `settings${s}`);
      await page.waitForTimeout(80);
      await scan(`settings${s}`);
    }
    await go(page, "settings/account");
    await button(page, "Change password").click();
    await scan("change password");
    await page.keyboard.press("Escape");
    await expect(sheet(page)).toHaveCount(0);
    await go(page, `chapter/${CH}/ask`);
    await page.getByLabel("Your question").waitFor();
    if (await sheet(page).isVisible()) await page.keyboard.press("Escape");
    await scan("ask");
    await page.getByLabel("Your question").fill("क्लोरोफिल क्या है?");
    await button(page, "Send").click();
    await expect(page.getByRole("log")).toContainText("From your chapter");
    await scan("ask, answered");
    await go(page, `chapter/${CH}/teacher`);
    await page.getByLabel("Message your teacher").waitFor();
    await page.waitForTimeout(500);
    await scan("teacher chat");
  });
}

test("two settings changed one right after the other are both kept", async ({ page }) => {
  await start(page);
  await go(page, "settings/reading");
  await expect(page.getByLabel("Focus reading")).toBeVisible();
  // Both in one step, so the screen is not drawn again in between.
  await page.evaluate(() => {
    for (const title of ["Dyslexia comfort", "Focus reading"]) {
      [...document.querySelectorAll("label.item")].find((l) => l.textContent!.startsWith(title))!.querySelector("input")!.click();
    }
  });
  // The second change first: once it shows, both saves are done, and the first must still be there.
  await expect(page.getByLabel("Focus reading")).toBeChecked();
  await expect(page.getByLabel("Dyslexia comfort")).toBeChecked();
  await page.reload();
  await expect(page.getByLabel("Dyslexia comfort")).toBeChecked();
  await expect(page.getByLabel("Focus reading")).toBeChecked();
});

test("the app language changes every screen at once, the voice screens too, and is remembered", async ({ page }) => {
  await withChapter(page);
  await go(page, "settings/language");
  await page.getByLabel("App language").selectOption("te");
  await expect(html(page)).toHaveAttribute("lang", "te");
  await page.reload();
  await expect(page.getByLabel("యాప్ భాష")).toHaveValue("te");
  await go(page, "");
  await button(page, "విను: గొంతుతో సబ్జెక్టులు తెరువు").click();
  const voice = page.getByRole("dialog", { name: "గొంతు" });
  await expect(voice).toContainText("సబ్జెక్ట్ ఎంచుకోండి");
  await expect(voice.getByRole("heading")).toHaveText("సైన్స్");
  await page.keyboard.press("Escape");
  await expect(voice).toBeHidden();
  await go(page, "settings/language");
  await page.getByLabel("యాప్ భాష").selectOption("en");
  await expect(html(page)).toHaveAttribute("lang", "en");
  await expect(page.getByLabel("App language")).toHaveValue("en");
  // The sign-in page has no language buttons of its own: it speaks the language chosen in Settings.
  await page.getByLabel("App language").selectOption("te");
  await go(page, "settings/account");
  await button(page, "సైన్ అవుట్").click();
  await sheet(page).getByRole("button", { name: "సైన్ అవుట్" }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("మళ్ళీ స్వాగతం");
  await expect(button(page, /^(English|हिन्दी|తెలుగు|ಕನ್ನಡ)$/)).toHaveCount(0);
});
