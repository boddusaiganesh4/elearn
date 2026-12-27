// Moving around on a phone: where Back leads, the two footers, the voice bubble's place and the movement between pages
// (UI-OVERHAUL-PLAN.md 3.2, 3.3 and 3.5).
import { expect, test, type Page } from "@playwright/test";

const CH = "how-plants-make-food";
const PHONE = { width: 412, height: 915 };

test.use({ viewport: PHONE });

async function signIn(page: Page) {
  await page.getByLabel("Email", { exact: true }).fill("asha@school.example");
  await page.getByLabel("Password", { exact: true }).fill("green leaves cook sunlight");
  await page.getByRole("button", { name: "Sign in" }).click();
}

/** Signed in, with one chapter on the phone and its tips seen. */
async function start(page: Page) {
  await page.goto("/");
  await signIn(page);
  await page.getByRole("button", { name: "Download", exact: true }).click();
  await expect(page.getByText("Ready. Works without internet.")).toBeVisible({ timeout: 20_000 });
}

const main = (page: Page, name: string) => page.getByRole("navigation", { name: "Main" }).getByRole("button", { name });
const tab = (page: Page, name: string | RegExp) => page.getByRole("navigation", { name: "Chapter areas" }).getByRole("button", { name });
const url = (page: Page) => new URL(page.url()).hash || "#/";
const at = async (page: Page, hash: string) => expect.poll(() => url(page)).toBe(hash);
/** How many pages of the app are underneath this one. */
const under = (page: Page) => page.evaluate(() => (history.state as { trail: string[] }).trail);
/** Opens the chapter from its subject, and closes the tips of the first visit. */
async function openFromSubject(page: Page) {
  await main(page, "Subjects").click();
  await page.locator(".subject").first().click();
  await at(page, "#/subject/K7M2QX");
  await page.getByRole("button", { name: /How plants make food/ }).click();
  await at(page, `#/chapter/${CH}`);
  const tips = page.getByRole("dialog");
  await expect(tips).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(tips).toHaveCount(0);
}

test("Subjects, Progress and You go back to Home, and changing tabs makes no trail", async ({ page }) => {
  await start(page);
  for (const [name, hash] of [["Subjects", "#/subjects"], ["Progress", "#/progress"], ["You", "#/settings"], ["Subjects", "#/subjects"]]) {
    await main(page, name).click();
    await at(page, hash);
    await expect(page.getByRole("heading", { name, level: 1 })).toBeVisible();
    await expect(main(page, name)).toHaveAttribute("aria-current", "page");
    expect(await under(page)).toEqual(["#/"]);
  }
  await page.goBack();
  await at(page, "#/");
  await expect(main(page, "Home")).toHaveAttribute("aria-current", "page");
  // Home from anywhere is the bottom of the pile.
  await main(page, "Subjects").click();
  await page.locator(".subject").first().click();
  await expect(page.getByRole("heading", { name: "Science", level: 1 })).toBeVisible();
  await main(page, "Home").click();
  await at(page, "#/");
  expect(await under(page)).toEqual([]);
});

test("the chat button on Home opens Tutor and My teacher, and Back returns to Home", async ({ page }) => {
  await start(page);
  await page.locator(".over").getByRole("button", { name: "Ask the tutor or your teacher" }).click();
  await at(page, `#/chapter/${CH}/ask`);
  const who = page.getByRole("group", { name: "Who to ask" });
  await expect(who.getByRole("button", { name: "Tutor" })).toHaveAttribute("aria-pressed", "true");
  await expect(who.getByRole("button", { name: /My teacher/ })).toBeVisible();
  await page.locator(".chapter-bar").getByRole("button", { name: "Back" }).click();
  await at(page, "#/");
  expect(await under(page)).toEqual([]);
});

const bell = (page: Page) => page.locator(".over").getByRole("button", { name: /^Notifications/ });
const notes = (page: Page) => page.getByRole("dialog", { name: "Notifications" });

test("the bell opens a small panel under itself, which X and Back close, and a reply opens in the teacher chat", async ({ page }) => {
  await start(page);
  await expect(bell(page)).toHaveAccessibleName("Notifications, 1 new");
  await bell(page).click();
  const sheet = notes(page);
  await expect(sheet.getByRole("button", { name: /repli|Teacher reply/ })).toBeVisible();
  // Under the bell and inside the screen, not at the bottom; today's practice is not news.
  // Measured once it has finished sliding into place.
  await sheet.evaluate((el) => Promise.all(el.getAnimations().map((a) => a.finished)));
  const from = (await bell(page).boundingBox())!;
  const panel = (await sheet.boundingBox())!;
  expect(panel.y).toBeGreaterThanOrEqual(from.y + from.height);
  expect(panel.y).toBeLessThan(from.y + from.height + 24);
  expect(panel.x).toBeGreaterThanOrEqual(0);
  expect(panel.x + panel.width).toBeLessThanOrEqual(PHONE.width);
  await expect(sheet.getByRole("button", { name: /Practise/ })).toHaveCount(0);
  await sheet.getByRole("button", { name: "Close" }).click();
  await expect(sheet).toHaveCount(0);
  await at(page, "#/");
  await bell(page).click();
  await page.goBack();
  await expect(sheet).toHaveCount(0);
  await at(page, "#/");
  await bell(page).click();
  await sheet.getByRole("button", { name: /repli|Teacher reply/ }).click();
  await expect.poll(() => url(page)).toMatch(new RegExp(`^#/chapter/${CH}/teacher`));
  await page.goBack();
  await at(page, "#/");
  await expect(sheet).toHaveCount(0);
});

const noReplies = (page: Page) => page.route("**/v1/public/classes/*/replies*", (route) => route.fulfill({ json: { replies: [] }, headers: { "Access-Control-Allow-Origin": "*" } }));

/** The class of the test server, as `change` leaves it. Asked for in full each time, never "not modified". */
async function classAs(page: Page, change: (index: { chapters: Record<string, unknown>[] }) => void) {
  await page.route(/\/v1\/classes\/K7M2QX$/, async (route) => {
    const headers = { ...route.request().headers() };
    delete headers["if-none-match"];
    const res = await route.fetch({ headers });
    const index = await res.json();
    change(index);
    await route.fulfill({ response: res, json: index });
  });
}
const quiet = (index: { chapters: Record<string, unknown>[] }) => void (index.chapters = index.chapters.map((c) => ({ ...c, announce: false })));

test("a chapter and a subject the teacher adds later are told once, until they are opened", async ({ page }) => {
  await noReplies(page);
  await classAs(page, quiet);
  await start(page);
  await expect(bell(page)).toHaveAccessibleName("Notifications");
  await bell(page).click();
  await expect(notes(page).getByText("Nothing new")).toBeVisible();
  await page.keyboard.press("Escape");

  // Later the teacher adds a chapter, and the student is added to another subject.
  await classAs(page, (index) => {
    quiet(index);
    index.chapters.push({ chapterId: "how-rivers-run", title: "How rivers run", version: 1, manifestUrl: "/class-packs/none/how-rivers-run/1/manifest.json", publishedAt: "2026-12-30T10:00:00Z", clientBytes: 1000 });
  });
  await page.route("**/v1/me/classes", async (route) => {
    if (route.request().method() !== "GET") return route.continue();
    const res = await route.fetch();
    await route.fulfill({ response: res, json: [...(await res.json()), { classCode: "ENG222", name: "Class 10 English", language: "hi", role: "student" }] });
  });
  await page.route(/\/v1\/classes\/ENG222$/, (route) => route.fulfill({ json: { classCode: "ENG222", name: "Class 10 English", subject: "English", grade: 10, language: "hi", teacherName: "A. Thomas", chapters: [] }, headers: { "Access-Control-Allow-Origin": "*" } }));
  await page.reload();
  await expect(bell(page)).toHaveAccessibleName("Notifications, 2 new", { timeout: 20_000 });
  await bell(page).click();
  await expect(notes(page).getByRole("button", { name: /English New subject with A\. Thomas/ })).toBeVisible();
  await notes(page).getByRole("button", { name: /How rivers run/ }).click();
  await at(page, "#/chapter/how-rivers-run");
  await page.goBack();
  await at(page, "#/");
  await expect(bell(page)).toHaveAccessibleName("Notifications, 1 new");
  await bell(page).click();
  await notes(page).getByRole("button", { name: /English/ }).click();
  await at(page, "#/subject/ENG222");
  await page.goBack();
  await expect(bell(page)).toHaveAccessibleName("Notifications");
});

test("Read and Ask go back to the chapter's page, and then to where the chapter was opened", async ({ page }) => {
  await start(page);
  await openFromSubject(page);
  await tab(page, "Read").click();
  await at(page, `#/chapter/${CH}/read`);
  await tab(page, /^Ask/).click();
  await at(page, `#/chapter/${CH}/ask`);
  await page.locator(".chapter-bar").getByRole("button", { name: "Back" }).click();
  await expect(page.getByRole("heading", { name: "Your path" })).toBeVisible();
  await expect(tab(page, "Chapter")).toHaveAttribute("aria-current", "page");
  // The Chapter tab steps back to the same page instead of adding it again.
  const before = await under(page);
  await tab(page, "Read").click();
  await tab(page, "Chapter").click();
  await expect.poll(() => under(page)).toEqual(before);
  await page.locator(".over").getByRole("button", { name: "Back" }).click();
  await at(page, "#/subject/K7M2QX");
});

test("the first visit's tips keep the keyboard when the chapter is reached from its original pages", async ({ page }) => {
  await start(page);
  await page.evaluate((id) => (location.hash = `#/chapter/${id}/pages?pg=11`), CH);
  await expect(page.locator(".page-viewer")).toBeVisible();
  await page.evaluate((id) => (location.hash = `#/chapter/${id}/learn`), CH);
  await expect(page.getByRole("dialog", { name: "Follow your path" })).toBeVisible();
  await page.waitForTimeout(500);
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog")).toHaveCount(0);
});

test("a chapter opened straight at Read has its own page underneath; opened by its address, Back finds the way up", async ({ page }) => {
  await start(page);
  await page.evaluate((id) => (location.hash = `#/chapter/${id}/learn`), CH);
  await expect(page.getByRole("dialog")).toBeVisible();
  await page.keyboard.press("Escape");
  await page.locator(".sc-sea").getByRole("button", { name: /^(Start|Continue)/ }).click();
  await at(page, `#/chapter/${CH}/read`);
  await tab(page, "Home").click();
  await at(page, "#/");
  await page.locator(".hero").getByRole("button", { name: /^Continue/ }).click();
  await expect(page).toHaveURL(/\/read/);
  await page.locator(".reader-bar").getByRole("button", { name: "Back" }).click();
  await at(page, `#/chapter/${CH}/learn`);
  await page.goBack();
  await at(page, "#/");

  // A cold start on a page deep inside: nothing is underneath, so the arrow goes one page up each time.
  await page.goto("about:blank");
  await page.goto(`/#/chapter/${CH}/ask`);
  await page.locator(".chapter-bar").getByRole("button", { name: "Back" }).click();
  await at(page, `#/chapter/${CH}/learn`);
  await page.locator(".over").getByRole("button", { name: "Back" }).click();
  await at(page, "#/");
});

test("a panel closes first, and any other page goes back to the page before it", async ({ page }) => {
  await start(page);
  await openFromSubject(page);
  // A page for one task has no footer, and goes back to where it was opened.
  await page.getByRole("button", { name: /^Flashcards/ }).first().click();
  await at(page, `#/chapter/${CH}/cards`);
  await expect(page.locator(".footbar")).toHaveCount(0);
  await page.goBack();
  await expect(page.locator(".footbar")).toBeVisible();
  await tab(page, "Read").click();
  await page.getByRole("button", { name: "Reading options" }).click();
  await expect(page.getByRole("dialog")).toBeVisible();
  await page.goBack();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await at(page, `#/chapter/${CH}/read`);
  await page.goBack();
  await expect(tab(page, "Chapter")).toHaveAttribute("aria-current", "page");
  // A page of You.
  await tab(page, "Home").click();
  await main(page, "You").click();
  await page.getByRole("button", { name: "Help" }).click();
  await at(page, "#/settings/help");
  await page.getByText("What is the round bubble?").click();
  await expect(page.getByText(/plays audio lessons/)).toBeVisible();
  await page.getByRole("button", { name: "Back to You" }).click();
  await at(page, "#/settings");
});

test("after signing out or in, the pages from before cannot be reached", async ({ page }) => {
  await start(page);
  await main(page, "You").click();
  await page.getByRole("button", { name: "Asha Kumar" }).click();
  await page.getByRole("button", { name: "Sign out" }).click();
  await page.getByRole("dialog", { name: "Sign out" }).getByRole("button", { name: "Sign out" }).click();
  await expect(page.getByRole("button", { name: "Sign in" })).toBeVisible();
  await at(page, "#/login");
  expect(await under(page)).toEqual([]);
  await signIn(page);
  await expect(main(page, "Home")).toHaveAttribute("aria-current", "page");
  await at(page, "#/");
  expect(await under(page)).toEqual([]);
});

test("old addresses of a class still open", async ({ page }) => {
  await start(page);
  await page.goto("/#/class/10-a");
  await expect(page.getByRole("heading", { name: "Subjects", level: 1 })).toBeVisible();
  await expect(page.locator(".subject").first()).toBeVisible();
});

const bubbleAt = (page: Page) =>
  page.evaluate(() => {
    const r = document.querySelector(".vb-ring")!.getBoundingClientRect();
    return { x: r.x + r.width / 2, y: r.y + r.height / 2, size: r.width };
  });
const settled = async (page: Page, want: { x: number; y: number; size: number }) => {
  await expect.poll(async () => {
    const b = await bubbleAt(page).catch(() => ({ x: 0, y: 0, size: 0 }));
    return Math.max(Math.abs(b.x - want.x), Math.abs(b.y - want.y), Math.abs(b.size - want.size));
  }).toBeLessThan(3);
};

test("the bubble sits in the footer's curve, can be dragged away and put back, and is small on pages for one task", async ({ page }) => {
  await start(page);
  await expect(page.locator(".vb-tip")).toHaveCount(0, { timeout: 12_000 });
  const bar = (await page.locator(".footbar").boundingBox())!;
  const home = { x: PHONE.width / 2, y: bar.y + 15, size: 66 };
  await settled(page, home);
  const curve = () => page.evaluate(() => getComputedStyle(document.querySelector(".footbar")!, "::before").transform);
  expect(await curve()).toBe("none");

  const drag = async (from: { x: number; y: number }, to: { x: number; y: number }) => {
    await page.mouse.move(from.x, from.y);
    await page.mouse.down();
    await page.mouse.move(to.x, to.y, { steps: 8 });
    await page.mouse.up();
  };
  await drag(home, { x: 360, y: 500 });
  await settled(page, { x: PHONE.width - 44, y: 500, size: 68 });
  await expect.poll(curve).toBe("matrix(1, 0, 0, 0, 0, 0)");
  // It stays there on other pages and after a restart.
  await main(page, "Progress").click();
  await page.reload();
  await settled(page, { x: PHONE.width - 44, y: 500, size: 68 });
  // Dropped near its place, it goes back into it.
  await drag({ x: PHONE.width - 44, y: 500 }, { x: home.x + 50, y: home.y - 40 });
  await settled(page, home);
  await expect.poll(curve).toBe("none");

  await page.goto(`/#/chapter/${CH}/cards`);
  const dock = page.locator(".practice-top .vb-dock");
  await expect(dock).toBeVisible();
  const spot = (await dock.boundingBox())!;
  await settled(page, { x: spot.x + spot.width / 2, y: spot.y + spot.height / 2, size: 46 });
  // A tap opens the voice screens, from there too.
  await page.mouse.click(spot.x + spot.width / 2, spot.y + spot.height / 2);
  await expect(page.getByRole("dialog", { name: "Voice" })).toBeVisible();
});

test("a card opens into its page and folds up again; a tap during a movement counts; calm mode has no movement", async ({ page }) => {
  await page.addInitScript(() => {
    const seen = ((window as unknown as { moves: string[] }).moves = []) as string[];
    const start = Document.prototype.startViewTransition;
    Document.prototype.startViewTransition = function (this: Document, update) {
      seen.push(document.documentElement.dataset.move ?? "");
      return start.call(this, update);
    };
  });
  await start(page);
  const moves = () => page.evaluate(() => (window as unknown as { moves: string[] }).moves.splice(0));
  await moves();
  await main(page, "Subjects").click();
  await expect(page.locator(".subject").first()).toBeVisible();
  await page.locator(".subject").first().click();
  await expect(page.getByRole("heading", { name: "Science", level: 1 })).toBeVisible();
  await page.goBack();
  await expect(page.getByRole("heading", { name: "Subjects", level: 1 })).toBeVisible();
  expect(await moves()).toEqual(["tab", "in", "back"]);
  await expect.poll(() => page.evaluate(() => document.documentElement.dataset.move)).toBeUndefined();

  // Two taps straight after each other: the second is not swallowed by the movement of the first.
  const p = (await main(page, "Progress").boundingBox())!, y = (await main(page, "You").boundingBox())!;
  await page.mouse.click(p.x + p.width / 2, p.y + p.height / 2);
  await page.waitForTimeout(60);
  await page.mouse.click(y.x + y.width / 2, y.y + y.height / 2);
  await at(page, "#/settings");

  await page.getByRole("button", { name: "Appearance" }).click();
  await page.getByLabel("Calm mode").click();
  await expect(page.locator("html")).toHaveAttribute("data-motion", "calm");
  await moves();
  await main(page, "Home").click();
  await at(page, "#/");
  expect(await moves()).toEqual([]);
});

test("going back finds the page where it was scrolled", async ({ page }) => {
  await page.setViewportSize({ width: 412, height: 520 });
  await start(page);
  await main(page, "You").click();
  await expect(page.getByRole("heading", { name: "You", level: 1 })).toBeVisible();
  await page.getByRole("button", { name: "Help" }).scrollIntoViewIfNeeded();
  const top = await page.evaluate(() => window.scrollY);
  expect(top).toBeGreaterThan(80);
  await page.getByRole("button", { name: "Help" }).click();
  await at(page, "#/settings/help");
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBe(0);
  await page.goBack();
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBe(top);
});

test("nothing is hidden behind the footer: the last line of every page can be scrolled above it", async ({ page }) => {
  await start(page);
  for (const size of [PHONE, { width: 360, height: 740 }]) {
    await page.setViewportSize(size);
    for (const hash of ["/", "/subjects", "/subject/K7M2QX", "/progress", "/settings", "/settings/reading", "/settings/data", `/chapter/${CH}/learn`, `/chapter/${CH}/read`, `/chapter/${CH}/ask`]) {
      await page.evaluate((h) => (location.hash = h), hash);
      await expect(page.locator(".footbar")).toBeVisible();
      const tips = page.getByRole("dialog");
      if (hash.endsWith("learn") && (await tips.waitFor({ timeout: 800 }).then(() => true, () => false))) await page.keyboard.press("Escape");
      await page.waitForTimeout(500);
      await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
      await page.waitForTimeout(150);
      const low = await page.evaluate(() => {
        const bar = document.querySelector(".footbar")!.getBoundingClientRect().top;
        // The middle of the bar is higher: the curve, and the bubble in it.
        const mid = innerWidth / 2;
        const out: string[] = [];
        document.querySelectorAll<HTMLElement>("#main button, #main a, #main p, #main h2, #main input, #main li").forEach((el) => {
          if (!el.checkVisibility?.({ visibilityProperty: true }) || el.closest(".sr-only") || el.closest("details:not([open])")) return;
          const range = document.createRange();
          range.selectNodeContents(el);
          for (const r of el.matches("button, input") ? [el.getBoundingClientRect()] : [...range.getClientRects()]) {
            const over = r.left < mid + 60 && r.right > mid - 60 ? 24 : 0;
            if (r.width > 2 && r.bottom > bar - over + 1) out.push(`${el.className || el.tagName} ${el.textContent?.slice(0, 20)} ${Math.round(r.bottom - bar + over)}`);
          }
        });
        if (document.documentElement.scrollWidth > innerWidth) out.push("wider than the screen");
        return [...new Set(out)];
      });
      expect(low, `${hash} at ${size.width}`).toEqual([]);
    }
  }
});

test("the audio player covers neither the question box nor the footer, whatever its height", async ({ page }) => {
  await start(page);
  await openFromSubject(page);
  await tab(page, "Read").click();
  await page.getByRole("button", { name: "Listen to the chapter" }).click();
  const player = page.locator(".dock");
  await expect(player).toBeVisible();
  await tab(page, /^Ask/).click();
  for (const size of ["100%", "200%"]) {
    await page.evaluate((s) => document.documentElement.style.setProperty("font-size", s), size);
    const gap = () => page.evaluate(() => {
      const box = (s: string) => document.querySelector(s)!.getBoundingClientRect();
      return Math.min(box(".dock").top - box(".ask-composer :is(textarea, input)").bottom, box(".footbar button").top - box(".dock").bottom);
    });
    await expect.poll(gap).toBeGreaterThanOrEqual(0);
  }
});
