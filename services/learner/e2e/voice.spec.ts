import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";

declare global {
  interface Window {
    elearnVoiceKey?: { free: () => boolean; open: () => void };
  }
}

/** The registry that serves the sample chapter with an audio lesson. */
async function useLessonRegistry(page: Page): Promise<void> {
  await page.route("http://localhost:8103/**", async (route) => route.fulfill({ response: await route.fetch({ url: route.request().url().replace("localhost:8103", "localhost:8143") }) }));
}

async function signIn(page: Page, email: string): Promise<void> {
  await page.goto("/");
  await page.getByLabel("Email", { exact: true }).fill(email);
  await page.getByLabel("Password", { exact: true }).fill("green leaves cook sunlight");
  await page.getByRole("button", { name: "Sign in" }).click();
}

/** The bubble never stands still, so it is pressed with the keyboard, as TalkBack and switch users do. */
const bubble = (page: Page) => page.locator(".vb");
const tapBubble = async (page: Page) => {
  await expect(bubble(page)).toBeVisible();
  await bubble(page).press("Enter");
};
/** What a student would say, typed into the box that is there for this. */
async function say(page: Page, words: string): Promise<void> {
  await tapBubble(page);
  await page.locator("#v-say").fill(words);
  await page.keyboard.press("Enter");
}
async function tell(page: Page, words: string): Promise<void> {
  await page.locator("#v-ask").fill(words);
  await page.keyboard.press("Enter");
}

async function noViolations(page: Page, where: string): Promise<void> {
  // The pictures and the waves are decoration; the words and buttons on top of them are what is checked.
  await page.waitForTimeout(900);
  const res = await new AxeBuilder({ page }).include(".voice").exclude(".v-cap i").exclude(".ans i").withTags(["wcag2a", "wcag2aa", "wcag22aa"]).analyze();
  expect(res.violations.map((v) => `${v.id} ${v.nodes.map((n) => `${n.target.join(" ")} ${n.any[0]?.message ?? ""}`).join(", ")}`), where).toEqual([]);
}

const talk = (page: Page) => page.locator(".v-talk");

test("by voice: the chapter with a lesson plays, others are coming soon, and the tutor works without internet", async ({ page, context }) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(String(e)));
  await useLessonRegistry(page);
  await signIn(page, "asha@school.example");
  await expect(page.getByRole("heading", { name: /How plants make food/i })).toBeVisible();

  await tapBubble(page);
  const voice = page.getByRole("dialog", { name: "Voice" });
  await expect(voice.getByRole("heading", { name: "Science" })).toBeVisible();
  await noViolations(page, "subjects");
  await voice.getByRole("button", { name: "Open Science" }).click();

  // The second chapter of the book is listed, and cannot be opened.
  await expect(voice.getByRole("heading", { name: "How plants make food" })).toBeVisible();
  await voice.getByRole("button", { name: "Next", exact: true }).click();
  await expect(voice.getByRole("heading", { name: "How animals breathe" })).toBeVisible();
  await expect(voice.getByText("The audio lesson is not ready yet")).toBeVisible();
  await noViolations(page, "coming soon");
  await voice.getByRole("button", { name: "Coming soon" }).click();
  await expect(voice.getByRole("heading", { name: "How animals breathe" })).toBeVisible();
  await voice.getByRole("button", { name: "Previous", exact: true }).click();

  // The lesson cannot be fetched: the screen says why, and the next tap tries again.
  await page.route("**/*.opus", (route) => route.abort());
  await voice.getByRole("button", { name: "Download" }).click();
  await expect(voice.locator(".v-title p")).toHaveText("The download did not finish. Tap to try again.", { timeout: 30_000 });
  await page.unroute("**/*.opus");
  // One tap downloads: there is no second Download button to find.
  await voice.getByRole("button", { name: "Download" }).click();
  await expect(voice.locator(".v-topic")).toContainText("What you will learn", { timeout: 20_000 });
  await expect(voice.locator(".v-cap")).toContainText("Priya Menon");
  await noViolations(page, "player");

  await context.setOffline(true);
  await say(page, "next topic");
  await expect(voice.locator(".v-topic")).toContainText("Topic 1 of");
  await say(page, "open tutor");
  await expect(talk(page)).toContainText("There is no internet");
  await noViolations(page, "tutor");

  // Nothing is kept for the teacher until the student says yes.
  const waiting = () => page.evaluate(() => new Promise<number>((ok) => {
    const open = indexedDB.open("alp");
    open.onsuccess = () => {
      const count = open.result.transaction("questions").objectStore("questions").count();
      count.onsuccess = () => ok(count.result);
    };
  }));
  await tell(page, "tell my teacher that I did not understand page two");
  await expect(talk(page)).toContainText("Shall I send it?");
  expect(await waiting()).toBe(0);
  await tell(page, "yes");
  await expect(talk(page)).toContainText("It will go to your teacher when you are online");
  expect(await waiting()).toBe(1);

  await tell(page, "close tutor");
  await expect(voice.locator(".v-topic")).toBeVisible();
  await page.keyboard.press("Escape");
  await page.keyboard.press("Escape");
  await page.keyboard.press("Escape");
  await expect(voice).toHaveCount(0);
  expect(errors).toEqual([]);
});

test("a student with Voice home starts on the big bubble and can leave it for the full app", async ({ page }) => {
  await useLessonRegistry(page);
  await signIn(page, "meera@school.example");
  const voice = page.getByRole("dialog", { name: "Voice" });
  await expect(voice.getByRole("heading", { name: "Tap anywhere to start" })).toBeVisible({ timeout: 20_000 });
  await noViolations(page, "voice home");
  await tapBubble(page);
  await expect(voice.getByRole("button", { name: "Open Science" })).toBeVisible();
  // The top buttons come back every time the subjects are opened again.
  await voice.getByRole("button", { name: "Home" }).click();
  await tapBubble(page);
  await expect(voice.getByText("Choose a subject")).toBeVisible();
  await voice.getByRole("button", { name: "Home" }).click();
  // Someone who cannot, or does not want to, speak leaves by touch.
  await voice.getByRole("button", { name: "Open the full app" }).click();
  await expect(voice).toHaveCount(0);
  await expect(page.getByRole("heading", { name: /How plants make food/i })).toBeVisible();
});

test("the Android app's held volume button: it opens the voice screens, but not while something plays", async ({ page }) => {
  await useLessonRegistry(page);
  await signIn(page, "asha@school.example");
  await expect(page.getByRole("heading", { name: /How plants make food/i })).toBeVisible();
  // What MainActivity asks; a browser cannot read the volume buttons themselves.
  const free = () => page.evaluate(() => window.elearnVoiceKey?.free());
  const hold = () => page.evaluate(() => window.elearnVoiceKey?.open());
  const voice = page.getByRole("dialog", { name: "Voice" });
  await expect.poll(free).toBe(true);
  await hold();
  await voice.getByRole("button", { name: "Open Science" }).click();
  await voice.getByRole("button", { name: "Download" }).click();
  // The lesson plays: the button is left to the volume.
  await expect(voice.locator(".v-cap")).toContainText("Priya Menon", { timeout: 20_000 });
  await expect.poll(free).toBe(false);
  await voice.getByRole("button", { name: "Pause" }).click();
  await expect.poll(free).toBe(true);
  // Voice is open and quiet: the hold is a tap on the bubble, which starts listening.
  await hold();
  await expect(page.locator("#v-say")).toBeVisible();
});

for (const [device, width, height] of [["phone", 412, 915], ["tablet", 800, 1100]] as const) test(`on a ${device}, no page is under the status bar`, async ({ page }) => {
  await page.setViewportSize({ width, height });
  await useLessonRegistry(page);
  await signIn(page, "asha@school.example");
  await expect(page.getByRole("heading", { name: /How plants make food/i })).toBeVisible();
  // A browser has no status bar, so the height a phone reports is set by hand.
  await page.addStyleTag({ content: "html:root { --safe-top: 66px !important; }" });
  await page.evaluate(() => (location.hash = "#/subject/K7M2QX"));
  const over = page.locator(".over");
  const back = over.getByRole("button", { name: "Back" });
  await expect(back).toBeVisible();
  const middle = async (what: typeof back) => { const b = (await what.boundingBox())!; return { top: b.y, y: b.y + b.height / 2 }; };
  expect((await middle(back)).top).toBeGreaterThanOrEqual(66);
  // Everything in the bar is on the arrow's line, and nothing of the scene's words is beside or above it.
  const y = (await middle(back)).y;
  for (const x of [over.locator(".over-title"), over.getByRole("button", { name: /^Message/ })]) if (await x.count()) expect(Math.abs((await middle(x)).y - y)).toBeLessThanOrEqual(9);
  expect((await middle(page.getByRole("heading", { name: "Science", level: 1 }))).top).toBeGreaterThan(y + 24);
  // The other pages without the app bar.
  for (const [path, what] of [["/", page.locator(".brand:visible")], ["/subjects", page.getByRole("heading", { name: "Subjects", level: 1 })], ["/chapter/how-plants-make-food", over.getByRole("button", { name: "Back" })]] as const) {
    await page.evaluate((h) => (location.hash = h), path);
    await expect(what).toBeVisible();
    await expect.poll(async () => (await middle(what)).top, path).toBeGreaterThanOrEqual(66);
  }
});
