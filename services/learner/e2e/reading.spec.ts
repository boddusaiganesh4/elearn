// A whole chapter on a phone: read and heard without internet, the book's own pages, and the panels
// (UI-OVERHAUL-PLAN.md phase 4).
import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";

const CH = "how-plants-make-food";
test.use({ viewport: { width: 390, height: 844 } });

/** Signed in, with the chapter that has the book's pages on the phone. */
async function start(page: Page) {
  await page.route("http://localhost:8103/**", async (route) => route.fulfill({ response: await route.fetch({ url: route.request().url().replace("localhost:8103", "localhost:8123") }) }));
  await page.goto("/");
  await page.getByLabel("Email", { exact: true }).fill("asha@school.example");
  await page.getByLabel("Password", { exact: true }).fill("green leaves cook sunlight");
  await page.getByRole("button", { name: "Sign in" }).click();
  await page.getByRole("button", { name: "Download", exact: true }).click();
  await expect(page.getByText("Ready. Works without internet.")).toBeVisible({ timeout: 20_000 });
}
const open = (page: Page, path: string) => page.evaluate((h) => (location.hash = h), `#/chapter/${CH}/${path}`);
const noViolations = async (page: Page, where: string) => {
  await page.waitForFunction(() => document.getAnimations().every((a) => a.playState !== "running" || a.effect?.getTiming().iterations === Infinity));
  const res = await new AxeBuilder({ page }).exclude(".vb").withTags(["wcag2a", "wcag2aa", "wcag22aa"]).analyze();
  expect(res.violations.map((v) => `${v.id} ${v.nodes.map((n) => n.target.join(" ")).join(", ")}`), where).toEqual([]);
};

test("a whole chapter is read and heard with no internet", async ({ page, context }) => {
  await start(page);
  await open(page, "read");
  // The recordings are not on the phone yet: the player offers them.
  await page.getByRole("button", { name: "Listen to the chapter" }).click();
  const player = page.getByRole("region", { name: "Audio player" });
  await player.getByRole("button", { name: /^Download audio/ }).click();
  await expect(player.getByRole("button", { name: /^Download audio/ })).toHaveCount(0, { timeout: 20_000 });
  await expect(player).not.toContainText(/^0/);
  await player.getByRole("button", { name: "Close player" }).click();
  await context.setOffline(true);

  // Heard: every sentence has its own recording.
  await page.getByRole("button", { name: "Listen to the chapter" }).click();
  await player.getByRole("button", { name: /Open player/ }).click();
  const full = page.getByRole("dialog", { name: "Now listening" });
  const sound = page.getByTestId("audio-element");
  const total = await page.locator("[data-sentence]").count();
  const heard = new Set<string>();
  await expect(full.getByText(new RegExp(` of ${total}$`))).toBeVisible();
  // The test recordings are very short and the player goes on by itself: hold it on one sentence while stepping through.
  await full.getByRole("switch", { name: /^Repeat sentence/ }).check();
  await expect(async () => {
    const back = full.getByRole("button", { name: "Previous sentence" });
    if (await back.isEnabled()) await back.click({ timeout: 1000 });
    await expect(full.getByText(/^1 of /)).toBeVisible({ timeout: 500 });
  }).toPass();
  // Something is playing: a held volume button stays a volume button (MainActivity asks this).
  await expect.poll(() => page.evaluate(() => (window as unknown as { elearnVoiceKey: { free: () => boolean } }).elearnVoiceKey.free())).toBe(false);
  for (let n = 1; n <= total; n++) {
    await expect(full.getByText(new RegExp(`^${n} of `))).toBeVisible();
    await expect(sound).toHaveAttribute("src", /^blob:/);
    await expect.poll(async () => heard.has((await sound.getAttribute("src"))!)).toBe(false);
    heard.add((await sound.getAttribute("src"))!);
    if (n < total) await full.getByRole("button", { name: "Next sentence" }).click();
  }
  await expect(full.getByRole("button", { name: "Next sentence" })).toBeDisabled();
  await page.keyboard.press("Escape");
  await expect(full).toHaveCount(0);
  await player.getByRole("button", { name: "Close player" }).click();

  // Read: page by page to the end of the chapter.
  await page.getByRole("button", { name: /^Page \d of 3/ }).click();
  await page.getByRole("dialog", { name: "Go to a page" }).getByRole("button", { name: /Page 11/ }).click();
  await expect(page.getByRole("button", { name: "Page 1 of 3" })).toBeVisible();
  // A part counts as read after it was on the screen for a moment.
  const look = () => page.waitForTimeout(1500);
  await look();
  for (const n of [2, 3]) {
    await page.locator(".partbar").getByRole("button", { name: "Next page" }).click();
    await expect(page.getByRole("button", { name: `Page ${n} of 3` })).toBeVisible();
    await look();
  }
  await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
  await expect(page.locator(".read-end")).toBeInViewport();
  await look();
  await page.getByRole("navigation", { name: "Chapter areas" }).getByRole("button", { name: "Chapter" }).click();
  await expect(page.locator(".step.done").first()).toContainText("Read");
  await expect(page.getByText("1 of 4 done")).toBeVisible();
});

test("the book's pages are one long page: the address and the title follow, and a page can be made larger", async ({ page, context }) => {
  await start(page);
  await context.setOffline(true);
  await open(page, "pages?pg=1");
  await expect(page.getByRole("dialog", { name: "Book page 11" })).toBeVisible();
  await expect(page.getByRole("img", { name: "Page 11 of the book" })).toBeInViewport();
  await noViolations(page, "the book's pages");
  const body = page.locator(".page-viewer-body");
  await page.waitForTimeout(400);
  await body.evaluate((el) => el.scrollTo(0, el.querySelector<HTMLElement>('[data-page="2"]')!.offsetTop - 80));
  await expect(page.getByRole("dialog", { name: "Book page 12" })).toBeVisible();
  await expect(page).toHaveURL(/pg=2$/);
  const wide = () => page.getByRole("img", { name: "Page 12 of the book" }).evaluate((el) => el.clientWidth);
  const before = await wide();
  await page.getByRole("button", { name: "Zoom in" }).click();
  expect(await wide()).toBeGreaterThan(before * 1.4);
  await expect(page.getByRole("dialog", { name: "Book page 12" })).toBeVisible();
  await page.getByRole("button", { name: "Explain this page" }).click();
  await expect(page).toHaveURL(/\/read\?p=/);
});

test("a panel that opens another panel keeps the keyboard, and gives it back at the end", async ({ page }) => {
  await start(page);
  await open(page, "read");
  await page.getByRole("button", { name: "Reading options" }).focus();
  await page.keyboard.press("Enter");
  const options = page.getByRole("dialog", { name: "Reading options" });
  await expect(options).toBeVisible();
  await noViolations(page, "reading options");
  await options.getByRole("button", { name: /^Chapter language/ }).click();
  const language = page.getByRole("dialog", { name: "Chapter language" });
  await expect(language).toBeVisible();
  await expect(options).toHaveCount(0);
  await expect.poll(() => language.evaluate((el) => el.contains(document.activeElement))).toBe(true);
  await page.keyboard.press("Escape");
  await expect(language).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Reading options" })).toBeFocused();
});

for (const size of [{ width: 390, height: 844 }, { width: 768, height: 1024 }, { width: 1280, height: 800 }])
  test(`the small player is on the screen and covers no buttons of Read (${size.width})`, async ({ page }) => {
    await page.setViewportSize(size);
    await start(page);
    await open(page, "read");
    await page.getByRole("button", { name: "Listen to the chapter" }).click();
    await expect(page.locator(".dock")).toBeVisible();
    // Its edges, and whether anything of the page's bar is under it.
    await expect.poll(() => page.evaluate(() => {
      const d = document.querySelector(".dock")!.getBoundingClientRect();
      const b = document.querySelector(".partbar button")!.getBoundingClientRect();
      return [d.left >= 0, d.right <= innerWidth, d.bottom <= innerHeight, b.bottom <= d.top || b.top >= d.bottom];
    })).toEqual([true, true, true, true]);
    if (size.width === 390) {
      await page.locator(".dock-text").click();
      await noViolations(page, "full player");
    }
  });
