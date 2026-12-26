import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page, type Request } from "@playwright/test";
import { mkdirSync, readFileSync } from "node:fs";

const STUDENT = { email: "asha@school.example", password: "green leaves cook sunlight" };
const ALLOWED = ["localhost:8103", "localhost:8104", "localhost:8102", "localhost:5105"];

function track(page: Page): Request[] {
  const log: Request[] = [];
  page.on("request", (r) => {
    if (r.url().startsWith("http")) log.push(r);
  });
  return log;
}

/** A picture of the page when nothing on it moves any more, without the short message at the edge. */
async function picture(page: Page, path: string): Promise<void> {
  await page.waitForFunction(() => document.getAnimations().every((a) => a.playState !== "running" || a.timeline !== document.timeline || a.effect?.getTiming().iterations === Infinity));
  await page.screenshot({ path, style: ".toast { display: none !important; }" });
}

async function signIn(page: Page, email = STUDENT.email, password = STUDENT.password): Promise<void> {
  await page.getByLabel("Email", { exact: true }).fill(email);
  await page.getByLabel("Password", { exact: true }).fill(password);
  await page.getByRole("button", { name: "Sign in" }).click();
}

async function join(page: Page): Promise<void> {
  await page.goto("/");
  await signIn(page);
  await expect(page.getByRole("heading", { name: /How plants make food/i })).toBeVisible();
}

async function install(page: Page, audio = false): Promise<void> {
  await page.getByRole("button", { name: "Download", exact: true }).click();
  await expect(page.getByText("Ready. Works without internet.")).toBeVisible({ timeout: 20000 });
  if (audio) {
    await openMenu(page);
    await page.getByRole("dialog").getByRole("button", { name: /^Download audio/ }).click();
    await expect(page.getByRole("dialog").getByText("Audio is on this phone")).toBeVisible({ timeout: 20000 });
    await page.keyboard.press("Escape");
    await expect(page.getByRole("dialog")).toHaveCount(0);
  }
}

/** The ⋮ of the first chapter card: language, audio, share, delete and the version. */
async function openMenu(page: Page): Promise<void> {
  await page.getByRole("button", { name: /^More for/ }).first().click();
}

async function openChapter(page: Page): Promise<void> {
  await page.getByRole("button", { name: /^(Start|Open chapter)$/ }).click();
  await expect(page.locator("#para-p003")).toBeVisible();
}

/** The sample tools sit in one closed row on the Learn page. */
async function openSamples(page: Page): Promise<void> {
  const row = page.getByRole("button", { name: /^Coming later/ });
  if ((await row.getAttribute("aria-expanded")) === "false") await row.click();
  await expect(row).toHaveAttribute("aria-expanded", "true");
}

async function useV2Registry(page: Page, tamper = false): Promise<void> {
  await page.route("http://localhost:8103/**", async (route) => {
    const url = route.request().url().replace("localhost:8103", "localhost:8113");
    const res = await route.fetch({ url });
    if (tamper && url.endsWith("/2/content.json")) {
      const body = (await res.text()).replace("पौधे", "पेड़");
      return route.fulfill({ response: res, body });
    }
    return route.fulfill({ response: res });
  });
}

test.beforeEach(async ({ context }) => {
  await context.grantPermissions([]);
});

test("join, install, then read, listen, study, quiz and ask with the network blocked", async ({ page, context }) => {
  const log = track(page);
  await join(page);
  await install(page, true);
  await context.setOffline(true);
  await expect(page.getByText("Offline", { exact: false }).first()).toBeVisible();
  await openChapter(page);

  await page.getByRole("button", { name: "Simple" }).click();
  await expect(page.locator("#para-p002")).toContainText("धूप, पानी और हवा की एक गैस");
  await page.getByRole("button", { name: /^प्रकाश संश्लेषण/ }).first().click();
  await expect(page.getByRole("dialog")).toContainText("वह क्रिया जिसमें पौधे");
  await page.keyboard.press("Escape");

  await page.getByRole("button", { name: "Listen to the chapter" }).click();
  await expect(page.getByRole("region", { name: "Audio player" })).toBeVisible();
  await expect(page.getByTestId("audio-element")).toHaveAttribute("src", /^blob:/);

  await page.getByRole("button", { name: /^Quiz/ }).click();
  await page.getByLabel("जड़ से पानी खींचना").check();
  await page.getByRole("button", { name: "Check", exact: true }).click();
  await expect(page.getByText("पानी जड़ से आता है")).toBeVisible();
  await expect(page.getByRole("button", { name: "From the chapter" })).toBeVisible();
  await expect(page.getByText("Correct answer")).toHaveCount(0);
  await page.getByRole("button", { name: "Try again" }).click();
  await page.getByLabel("फूल को रंग देना").check();
  await page.getByRole("button", { name: "Check", exact: true }).click();
  await expect(page.getByText("Correct answer")).toBeVisible();
  await page.getByRole("button", { name: /Back to the chapter path/ }).click();

  await page.getByLabel("Your question").fill("क्लोरोफिल क्या है?");
  await page.getByRole("button", { name: "Send", exact: true }).click();
  await expect(page.getByText("पत्तियों का हरा पदार्थ है")).toBeVisible();
  await expect(page.getByText("From your chapter")).toBeVisible();
  await page.getByRole("log").getByRole("button", { name: /^From your chapter/ }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Open in Read" }).click();
  await expect(page.locator("#para-p003")).toHaveAttribute("data-highlight", "true");

  for (const r of log) expect(ALLOWED.some((h) => r.url().includes(h)), r.url()).toBe(true);
});

test("update v1 to v2 downloads exactly manifest.json and content.json", async ({ page }) => {
  const log = track(page);
  await join(page);
  await install(page);
  await useV2Registry(page);
  log.length = 0;
  await page.reload();
  await expect(page.getByText("Update available").first()).toBeVisible({ timeout: 15000 });
  log.length = 0;
  await page.getByRole("button", { name: "Update", exact: true }).click();
  await expect(page.getByText("Update available")).toHaveCount(0, { timeout: 15000 });
  await openMenu(page);
  await expect(page.getByRole("dialog")).toContainText("Version 2");
  // Files come from the class's own folder (registry layout v2, plan 6.12).
  const files = log.map((r) => r.url()).filter((u) => u.includes("/class-packs/K7M2QX/")).map((u) => u.split("/class-packs/K7M2QX/")[1]).sort();
  expect(files).toEqual(["how-plants-make-food/2/content.json", "how-plants-make-food/2/manifest.json"]);
});

test("a chapter with book pages reads page by page and opens the original page offline", async ({ page, context }) => {
  await page.route("http://localhost:8103/**", async (route) => route.fulfill({ response: await route.fetch({ url: route.request().url().replace("localhost:8103", "localhost:8123") }) }));
  await join(page);
  await install(page);
  await context.setOffline(true);
  await openChapter(page);

  // Read is grouped by page, and the skipped page says so.
  await expect(page.getByRole("button", { name: "Original page 11", exact: true })).toBeVisible();
  await expect(page.getByText("Your teacher skipped this page.", { exact: false })).toBeVisible();
  await expect(page.getByRole("button", { name: "Page 1 of 3" })).toBeVisible();

  await page.getByRole("button", { name: "Original page 12", exact: true }).click();
  await expect(page.getByRole("dialog", { name: "Book page 12" })).toBeVisible();
  await expect(page.getByRole("img", { name: "Page 12 of the book" })).toBeInViewport();
  await page.getByRole("button", { name: "Next page" }).click();
  await expect(page.getByRole("dialog", { name: "Book page 13" })).toBeVisible();
  await expect(page.getByRole("img", { name: "Page 13 of the book" })).toBeInViewport();
  await expect(page.getByRole("button", { name: "Explain this page" })).toBeDisabled();
  await page.getByRole("button", { name: "All pages" }).click();
  await page.getByRole("dialog", { name: "Go to a page" }).getByRole("button", { name: /Page 12/ }).click();
  await expect(page.getByRole("dialog", { name: "Book page 12" })).toBeVisible();
  await page.getByRole("button", { name: "Explain this page" }).click();
  await expect(page.locator("#para-p003")).toBeVisible();
  await expect(page.getByRole("img", { name: /of the book/ })).toHaveCount(0);
});

test("a student switches between English and Hindi offline and keeps the place and progress", async ({ page, context }) => {
  await page.setViewportSize({ width: 360, height: 800 });
  await page.route("http://localhost:8103/**", async (route) => route.fulfill({ response: await route.fetch({ url: route.request().url().replace("localhost:8103", "localhost:8133") }) }));
  await join(page);
  await install(page);
  await context.setOffline(true);
  await page.getByRole("button", { name: /^(Start|Open chapter)$/ }).click();
  const close = page.getByRole("dialog").getByRole("button", { name: /Close|Skip/ }).first();
  await close.click();
  const tabs = page.getByRole("navigation", { name: "Chapter areas" });

  // English is the default, with its own two levels.
  await tabs.getByRole("button", { name: "Read" }).click();
  await expect(page.locator("#para-p002")).toContainText("Plants make their own food");
  await expect(page.getByRole("button", { name: "Source", exact: true })).toHaveCount(0);
  await page.getByRole("button", { name: "Simple", exact: true }).click();
  await expect(page.locator("#para-p002")).toContainText("Plants make food with sunlight");

  // One quiz question answered in English.
  await tabs.getByRole("button", { name: "Chapter" }).click();
  await page.getByRole("button", { name: /^Quiz/ }).first().click();
  await page.getByLabel("It catches sunlight").check();
  await page.getByRole("button", { name: "Check", exact: true }).click();
  await page.getByRole("button", { name: /^Next/ }).click();
  await expect(page.getByText("Where does photosynthesis mostly happen?")).toBeVisible();
  await page.getByRole("button", { name: /Back to the chapter path|Close/ }).first().click();

  // Switch to Hindi: the same place, with the same progress.
  await tabs.getByRole("button", { name: "Read" }).click();
  await page.getByRole("button", { name: "Chapter language: English" }).click();
  await page.getByRole("dialog", { name: "Chapter language" }).getByRole("button", { name: /हिन्दी/ }).click();
  await expect(page.locator("#para-p002")).toContainText("धूप, पानी और हवा की एक गैस");
  await tabs.getByRole("button", { name: "Chapter" }).click();
  await page.getByRole("button", { name: /^Quiz/ }).first().click();
  await expect(page.getByText("प्रकाश संश्लेषण मुख्य रूप से कहाँ होता है?")).toBeVisible();
  await page.getByRole("button", { name: /Back to the chapter path|Close/ }).first().click();

  // The choice is remembered, and switching back works without the network.
  await tabs.getByRole("button", { name: "Read" }).click();
  await expect(page.locator("#para-p002")).toContainText("धूप, पानी और हवा की एक गैस");
  await page.getByRole("button", { name: "Chapter language: हिन्दी" }).click();
  await page.getByRole("dialog", { name: "Chapter language" }).getByRole("button", { name: /^English/ }).click();
  await expect(page.locator("#para-p002")).toContainText("Plants make food with sunlight");
});

test("a tampered update fails and the old version stays usable", async ({ page }) => {
  await join(page);
  await install(page);
  await useV2Registry(page, true);
  await page.reload();
  await expect(page.getByText("Update available").first()).toBeVisible({ timeout: 15000 });
  await page.getByRole("button", { name: "Update", exact: true }).click();
  await expect(page.getByRole("alert")).toContainText("Download failed");
  await openMenu(page);
  await expect(page.getByRole("dialog")).toContainText("Version 1");
  await page.keyboard.press("Escape");
  await openChapter(page);
});

test("study progress is never sent, and nothing asks to send it", async ({ page }) => {
  const log = track(page);
  await join(page);
  await install(page);
  await openChapter(page);
  await page.getByRole("button", { name: /^Quiz/ }).click();
  await page.getByLabel("धूप को पकड़ना").check();
  await page.getByRole("button", { name: "Check", exact: true }).click();
  await expect(page.getByText("Correct answer")).toBeVisible();
  await page.goto("/#/chapter/how-plants-make-food/cards");
  await page.getByRole("button", { name: "Show answer" }).click();
  await page.getByRole("button", { name: "Still learning" }).click();
  await page.goto("/#/settings/data");
  await expect(page.getByRole("button", { name: /^Privacy/ }).first()).toBeVisible();
  await expect(page.getByText(/share (your )?progress/i)).toHaveCount(0);
  await page.evaluate(() => window.dispatchEvent(new Event("online")));
  await page.waitForTimeout(1000);
  expect(log.filter((r) => r.url().includes("/v1/events"))).toHaveLength(0);
});

test("outbox: a message written offline reaches the stub once and replays are duplicates", async ({ page, context, request }) => {
  // Only what the server answered: without a connection the app may try, and the try fails.
  let arrived = 0;
  page.on("response", (r) => {
    if (r.request().method() === "POST" && r.url().includes("/v1/events")) arrived++;
  });
  await join(page);
  await install(page);
  await context.setOffline(true);
  await openChapter(page);
  await page.evaluate(() => (location.hash = "#/chapter/how-plants-make-food/teacher"));
  await page.getByLabel("Message your teacher").fill("Can we see this in class?");
  await page.getByRole("button", { name: "Send to teacher" }).click();
  await expect(page.getByRole("log").getByText("Can we see this in class?")).toBeVisible();
  expect(arrived).toBe(0);
  await context.setOffline(false);
  const sent = page.waitForResponse((r) => r.url().includes("/v1/events") && r.request().method() === "POST", { timeout: 15000 });
  await page.evaluate(() => window.dispatchEvent(new Event("online")));
  const batch = (await sent).request().postDataJSON() as { events: { eventId: string }[] };
  const replay = await request.post("http://localhost:8102/v1/events", { data: batch });
  const body = await replay.json();
  expect(body.accepted).toBe(0);
  expect(body.duplicates).toBe(batch.events.length);
  expect(arrived).toBe(1);
});

test("escalation sends nothing before consent, then sends the question", async ({ page }) => {
  const events: string[] = [];
  page.on("request", (r) => {
    if (r.method() === "POST" && r.url().includes("/v1/events")) events.push(r.postData() ?? "");
  });
  await join(page);
  await install(page);
  await openChapter(page);
  const q = "हीरा कैसे बनता है";
  await page.getByLabel("Your question").fill(q);
  await page.getByRole("button", { name: "Send", exact: true }).click();
  await expect(page.getByText("यह बात इस अध्याय में नहीं है")).toBeVisible();
  await page.getByRole("button", { name: "Ask my teacher" }).click();
  await expect(page.getByRole("dialog")).toContainText("Your name and phone number are not sent");
  expect(events.filter((e) => e.includes("questionText"))).toHaveLength(0);
  await page.getByRole("dialog").getByRole("button", { name: "Send to teacher" }).click();
  await expect.poll(() => events.some((e) => e.includes("questionText") && e.includes('"consent":true')), { timeout: 15000 }).toBe(true);
});

for (const [code, message] of [["429", "Too many questions right now"], ["503", "The tutor is resting"]] as const) {
  test(`tutor ${code} shows a friendly message`, async ({ page }) => {
    await join(page);
    await install(page);
    await openChapter(page);
    await page.route("http://localhost:8104/**", (route) => route.continue({ headers: { ...route.request().headers(), "x-stub-fail": code } }));
    await page.getByLabel("Your question").fill("हीरा कैसे बनता है");
    await page.getByRole("button", { name: "Send", exact: true }).click();
    await expect(page.getByText(message)).toBeVisible();
  });
}

test("offline question without a stored answer shows chapter parts and can be saved", async ({ page, context }) => {
  await join(page);
  await install(page);
  await openChapter(page);
  await context.setOffline(true);
  await page.getByLabel("Your question").fill("पत्तियों में क्या होता है");
  await page.getByRole("button", { name: "Send", exact: true }).click();
  await expect(page.getByText("No internet. Here are the closest parts of your chapter.")).toBeVisible();
  await page.getByRole("button", { name: "Ask when I am online" }).click();
  await expect(page.getByRole("button", { name: "Will ask when you are online" })).toBeVisible();
  const asked = page.waitForRequest((r) => r.url().endsWith("/v1/tutor/ask") && r.method() === "POST", { timeout: 15000 });
  await context.setOffline(false);
  expect((await asked).postDataJSON().question).toBe("पत्तियों में क्या होता है");
});


test("preview screens make no network requests", async ({ page }) => {
  await join(page);
  await install(page);
  await openChapter(page);
  await page.waitForLoadState("networkidle");
  await page.waitForTimeout(800);
  const log = track(page);
  for (const name of [/^Audio dialogue/, /^Subject atlas/, /^Glossary Commons/]) {
    await openSamples(page);
    await page.getByRole("button", { name }).click();
    await expect(page.getByText(/Preview, sample content/)).toBeVisible();
    await page.getByRole("button", { name: /Back to the chapter path/ }).click();
  }
  expect(log.map((r) => r.url())).toEqual([]);
});

test("voice-only mode and English help ladder", async ({ page }) => {
  // Which voices the machine running the tests has must not decide whether there is a Play button.
  await page.addInitScript(() => { window.speechSynthesis.getVoices = () => [{ lang: "hi-IN" } as SpeechSynthesisVoice]; });
  await join(page);
  await install(page);
  await openChapter(page);
  await page.getByRole("button", { name: /^Listen.*No reading needed/ }).click();
  for (const n of ["Play", "Back a sentence", "Next sentence"]) await expect(page.getByRole("button", { name: n, exact: true })).toBeVisible();
  await expect(page.getByRole("button", { name: "Ask by voice", exact: true })).toBeVisible();
  await page.getByRole("button", { name: /Back to the chapter path/ }).click();
  await page.getByRole("button", { name: /^English help/ }).click();
  await page.getByLabel(/Level 1/).click();
  await expect(page.getByLabel(/Level 1/)).toBeChecked();
  await page.getByRole("button", { name: /Back to the chapter path/ }).click();
  await expect(page.locator("#para-p002")).toContainText("(photosynthesis)");
});

test("mind map tree keyboard behaviour", async ({ page }) => {
  await join(page);
  await install(page);
  await openChapter(page);
  await page.getByRole("button", { name: /^Mind map/ }).click();
  const tree = page.getByRole("tree");
  const root = tree.getByRole("treeitem").first();
  await expect(root).toHaveAttribute("aria-expanded", "true");
  await root.focus();
  await page.keyboard.press("ArrowDown");
  const chunk = page.getByRole("treeitem", { name: /क्या चाहिए, 1 items/ });
  await expect(chunk).toBeFocused();
  await page.keyboard.press("ArrowRight");
  await expect(chunk).toHaveAttribute("aria-expanded", "true");
  await page.keyboard.press("ArrowLeft");
  await expect(chunk).toHaveAttribute("aria-expanded", "false");
});

test("equation has a spoken accessible name", async ({ page }) => {
  await join(page);
  await install(page);
  await openChapter(page);
  await expect(page.getByRole("img", { name: /छह कार्बन डाइऑक्साइड/ })).toBeVisible();
});

test("adaptive layouts: three resizable panes, two panes, one pane with a tab bar (plan 3b)", async ({ page }) => {
  mkdirSync("screenshots", { recursive: true });
  await join(page);
  await install(page);
  await openChapter(page);
  // Expanded and up (1280): three panes with keyboard-operable splitters and collapse buttons.
  for (const c of [".panel-chapter", ".panel-ask", ".panel-study"]) await expect(page.locator(c)).toBeVisible();
  const splitter = page.getByRole("separator", { name: "Resize the Read and Ask panels" });
  const before = Number(await splitter.getAttribute("aria-valuenow"));
  await splitter.focus();
  await page.keyboard.press("ArrowRight");
  await page.keyboard.press("ArrowRight");
  expect(Number(await splitter.getAttribute("aria-valuenow"))).toBeGreaterThan(before);
  await page.getByRole("button", { name: "Hide the Learn panel" }).click();
  await expect(page.locator(".panel-study")).toHaveCount(0);
  await page.getByRole("button", { name: "Show the Learn panel" }).click();
  await expect(page.locator(".panel-study")).toBeVisible();
  await picture(page, "screenshots/desktop-1280.png");
  // Medium (700): chapter plus one supporting pane, switched in its header.
  await page.setViewportSize({ width: 700, height: 900 });
  await page.locator(".panel-study").getByRole("button", { name: /^Ask/ }).click(); // may carry the unread-reply badge
  await expect(page.locator(".panel-ask")).toBeVisible();
  await expect(page.locator(".panel-study")).toBeHidden();
  await page.locator(".panel-ask").getByRole("button", { name: "Learn", exact: true }).click();
  await expect(page.locator(".panel-study")).toBeVisible();
  await expect(page.locator(".panel-ask")).toBeHidden();
  await picture(page, "screenshots/tablet-700.png");
  // Compact (390): one pane and a bottom tab bar.
  await page.setViewportSize({ width: 390, height: 800 });
  // A phone shows the three tips on the first visit to Learn.
  await page.getByRole("dialog", { name: "Follow your path" }).getByRole("button", { name: "Close" }).click();
  const tabs = page.getByRole("navigation", { name: "Chapter areas" });
  for (const n of ["Home", "Chapter", "Read", "Ask"]) await expect(tabs.getByRole("button", { name: n })).toBeVisible();
  await tabs.getByRole("button", { name: "Read" }).click();
  await expect(page.locator(".panel-chapter")).toBeVisible();
  await expect(page.locator(".panel-ask")).toBeHidden();
  await picture(page, "screenshots/phone-390.png");
  await tabs.getByRole("button", { name: "Chapter" }).click();
  await expect(page.getByRole("heading", { name: "Your path" })).toBeVisible();
  await tabs.getByRole("button", { name: "Read" }).click();
  await page.getByRole("button", { name: "Listen to the chapter" }).click();
  await expect(page.getByRole("region", { name: "Audio player" })).toBeVisible();
  await picture(page, "screenshots/phone-player.png");
});

test("no horizontal overflow across the size-class matrix (plan 3b.4)", async ({ page }) => {
  mkdirSync("screenshots/matrix", { recursive: true });
  await join(page);
  await install(page);
  await openChapter(page);
  const sizes: [number, number][] = [[360, 800], [412, 915], [800, 360], [600, 960], [768, 1024], [1024, 768], [1280, 800], [1440, 900], [1920, 1080], [2560, 1440]];
  for (const [width, height] of sizes) {
    await page.setViewportSize({ width, height });
    await page.waitForTimeout(150);
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    expect(overflow, `horizontal overflow at ${width}x${height}`).toBeLessThanOrEqual(0);
    await expect(page.locator("#para-p003")).toBeAttached();
    await picture(page, `screenshots/matrix/chapter-${width}x${height}.png`);
  }
  await page.setViewportSize({ width: 360, height: 800 });
  await page.goto(page.url().replace(/#.*$/, "#/chapter/how-plants-make-food/map"));
  await expect(page.locator(".branch").first()).toBeVisible(); // a phone opens the map as a list
  expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);
  await page.getByRole("button", { name: "Map", exact: true }).click();
  await expect(page.getByRole("tree", { name: "Mind map" })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);
  await picture(page, "screenshots/matrix/map-360x800.png");
});

test("every place has an address: deep links, reload and the Back button (plan 3a)", async ({ page }) => {
  await join(page);
  await install(page);
  await openChapter(page);
  // Opening a tool pushes a history entry; Back returns to the tiles and focus goes back to the tile.
  await page.getByRole("button", { name: /^Quiz/ }).click();
  await expect(page).toHaveURL(/#\/chapter\/how-plants-make-food\/quiz$/);
  await page.reload();
  await expect(page.getByRole("button", { name: "Check", exact: true })).toBeVisible();
  await page.getByRole("button", { name: /Back to the chapter path/ }).click();
  await expect(page.getByRole("button", { name: /^Quiz/ })).toBeVisible();
  await page.getByRole("button", { name: /^Summary/ }).click();
  await page.goBack();
  await expect(page.getByRole("button", { name: /^Summary/ })).toBeFocused();
  // A paragraph link highlights it, also from a cold start.
  await page.goto(page.url().replace(/#.*$/, "#/chapter/how-plants-make-food/read?p=p002&level=simple"));
  await expect(page.locator("#para-p002")).toHaveAttribute("data-highlight", "true");
  await expect(page.locator("#para-p002")).toContainText("धूप, पानी और हवा की एक गैस");
  // Bad parameters fall back instead of breaking the page.
  await page.goto(page.url().replace(/#.*$/, "#/chapter/how-plants-make-food/read?p=<x>&level=huge"));
  await expect(page.locator("#para-p003")).toBeVisible();
});

test("mind map: full screen, expand and fold, zoom, node details and links (plan 4.5)", async ({ page }) => {
  await join(page);
  await install(page);
  await openChapter(page);
  await page.getByRole("button", { name: /^Mind map/ }).click();
  await expect(page).toHaveURL(/\/map$/);
  const map = page.getByRole("tree", { name: "Mind map" });
  await expect(map.getByRole("treeitem")).toHaveCount(5); // root and its four branches (two levels open)
  const inputs = map.getByRole("treeitem", { name: /क्या चाहिए, 1 items/ });
  await expect(inputs).toHaveAttribute("aria-expanded", "false");
  await inputs.locator(".mmc-toggle").click();
  await expect(inputs).toHaveAttribute("aria-expanded", "true");
  await expect(map.getByRole("treeitem")).toHaveCount(6);
  // Everything that is not used all the time sits behind "Map options".
  const menu = async (name: string | RegExp) => {
    await page.getByRole("button", { name: "Map options" }).click();
    await page.getByRole("dialog").getByRole("button", { name }).click();
    await expect(page.getByRole("dialog")).toHaveCount(0);
  };
  await menu("Expand all");
  await expect(map.getByRole("treeitem")).toHaveCount(9);
  await menu("Collapse all");
  await expect(map.getByRole("treeitem")).toHaveCount(1);
  await menu("Show 2 levels");
  await expect(map.getByRole("treeitem")).toHaveCount(5);
  // Zoom controls (buttons are the alternative to pinch and wheel).
  const zoom = () => page.locator(".mmc-world").evaluate((el) => new DOMMatrix(getComputedStyle(el).transform).a);
  const start = await zoom();
  await page.getByRole("button", { name: "Zoom in" }).click();
  await expect.poll(zoom).toBeGreaterThan(start);
  // The map fits itself a moment after "Show 2 levels": that must not undo the zoom.
  await page.waitForTimeout(600);
  expect(await zoom()).toBeGreaterThan(start);
  await page.getByRole("button", { name: "See all" }).click();
  await expect(map.getByRole("treeitem")).toHaveCount(9);
  // Selecting a node opens details and puts it in the URL; reload keeps it.
  await map.getByRole("treeitem", { name: /हरा पदार्थ/ }).click();
  await expect(page).toHaveURL(/map\?node=green$/);
  await expect(page.getByRole("complementary", { name: "हरा पदार्थ" })).toBeVisible();
  await page.reload();
  await expect(page.getByRole("complementary", { name: "हरा पदार्थ" })).toBeVisible();
  await menu("Expand all");
  await page.waitForTimeout(500);
  await picture(page, "screenshots/map-1280.png");
  // "Read in chapter" leaves the map for the reader; Back returns to the same node.
  await page.getByRole("button", { name: "Read in chapter" }).click();
  await expect(page.locator("#para-p003")).toHaveAttribute("data-highlight", "true");
  await page.goBack();
  await expect(page.getByRole("complementary", { name: "हरा पदार्थ" })).toBeVisible();
  // The same map as a list, with or without every meaning.
  await page.getByRole("button", { name: "List", exact: true }).click();
  await expect(page.locator(".branch")).toHaveCount(4);
  await page.getByRole("button", { name: "Map options" }).click();
  await page.getByRole("dialog").getByRole("switch", { name: /Show meanings/ }).click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(page.locator(".branch-meanings").filter({ hasText: "क्लोरोफिल" }).first()).toBeVisible();
  // Escape closes the details, then the map.
  await page.keyboard.press("Escape");
  await expect(page.getByRole("complementary")).toHaveCount(0);
  await page.keyboard.press("Escape");
  await expect(page.getByRole("button", { name: /^Mind map/ })).toBeVisible();
});

test("mind map on a phone: bottom sheet for details, no page overflow", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 800 });
  await join(page);
  await install(page);
  await page.getByRole("button", { name: /^(Start|Open chapter)$/ }).click();
  await page.goto(page.url().replace(/#.*$/, "#/chapter/how-plants-make-food/map?node=place"));
  await expect(page.locator(".node-detail.sheet")).toBeVisible();
  await expect(page.locator(".node-detail.sheet")).toContainText("कहाँ होता है");
  await page.waitForTimeout(400);
  await picture(page, "screenshots/map-phone-390.png");
  await page.locator(".node-detail").getByRole("button", { name: "Ask", exact: true }).click();
  await expect(page).toHaveURL(/\/ask$/);
  await expect(page.locator(".panel-ask")).toBeVisible();

  // On a phone the map opens as a list; a branch has its own address, and Back leaves it.
  await page.goto(page.url().replace(/#.*$/, "#/chapter/how-plants-make-food/map"));
  await expect(page.locator(".branch")).toHaveCount(4);
  await page.locator(".branch").first().click();
  await expect(page).toHaveURL(/map\?b=/);
  await expect(page.locator(".topic").first()).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  await page.getByRole("button", { name: "Back", exact: true }).click();
  await expect(page.locator(".branch")).toHaveCount(4);
  await page.getByRole("button", { name: "Map", exact: true }).click();
  await expect(page.getByRole("tree", { name: "Mind map" })).toBeVisible();
});

for (const scheme of ["light", "dark"] as const) {
  const scanner = (page: Page) => async (label: string) => {
    // A panel that is still sliding in is partly off the screen, and its buttons then count as too small to touch.
    await page.waitForFunction(() => document.getAnimations().every((a) => a.playState !== "running" || a.effect?.getTiming().iterations === Infinity));
    const res = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag22aa"]).analyze();
    const bad = res.violations.filter((v) => v.impact === "serious" || v.impact === "critical");
    expect(bad.map((v) => `${label}: ${v.id} ${v.nodes.map((n) => n.target.join(" ")).join(" | ")}`)).toEqual([]);
  };
  test(`axe: zero serious or critical violations in a chapter and its tools (${scheme})`, async ({ page }) => {
    await page.emulateMedia({ colorScheme: scheme });
    const scan = scanner(page);
    await page.goto("/");
    await scan("sign in");
    await signIn(page);
    await expect(page.getByRole("button", { name: "Download", exact: true })).toBeVisible();
    await install(page);
    await scan("home");
    await openChapter(page);
    await scan("reader");
    await page.getByRole("button", { name: /^प्रकाश संश्लेषण/ }).first().click();
    await scan("glossary");
    await page.keyboard.press("Escape");
    for (const tile of [/^Quiz/, /^Flashcards/, /^Words/, /^Summary/, /^Listen.*No reading needed/, /^English help/, /^Audio dialogue/]) {
      if (String(tile).includes("Audio dialogue")) await openSamples(page);
      await page.getByRole("button", { name: tile }).click();
      await scan(String(tile));
      await page.getByRole("button", { name: /Back to the chapter path/ }).click();
    }
    await page.getByRole("button", { name: /^Mind map/ }).click();
    await expect(page.getByRole("tree", { name: "Mind map" })).toBeVisible();
    await scan("mind map");
    await page.getByRole("tree", { name: "Mind map" }).getByRole("treeitem").first().click();
    await page.waitForFunction(() => document.getAnimations().every((a) => a.playState !== "running"));
    await scan("mind map details");
    await page.getByRole("button", { name: "List", exact: true }).click();
    await scan("mind map list");
  });
  test(`axe: zero serious or critical violations in Ask, Progress, review and You (${scheme})`, async ({ page }) => {
    await page.emulateMedia({ colorScheme: scheme });
    const scan = scanner(page);
    await join(page);
    await install(page);
    await openChapter(page);
    await page.getByLabel("Your question").fill("क्लोरोफिल क्या है?");
    await page.getByRole("button", { name: "Send", exact: true }).click();
    await expect(page.getByText("From your chapter")).toBeVisible();
    await scan("ask");
    await page.getByRole("button", { name: "Progress" }).click();
    await scan("progress");
    await page.getByRole("button", { name: "Home" }).click();
    await page.getByRole("region", { name: "Today" }).getByRole("button", { name: /^Practise 4 questions/ }).click();
    await expect(page.getByRole("heading", { name: "Today's review" })).toBeVisible();
    await scan("review");
    await page.getByRole("button", { name: "Show answer" }).click();
    await scan("review answer");
    await page.getByRole("button", { name: "You", exact: true }).click();
    await scan("settings");
    for (const tab of ["Appearance", "Reading", "Study and practice", "Language and audio", "Storage", "Privacy and data", "Help", "Asha Kumar"]) {
      await page.getByRole("button", { name: tab }).click();
      await scan(`settings ${tab}`);
    }
    await page.getByRole("button", { name: "Privacy and data" }).click();
    await page.getByRole("button", { name: /^Privacy In simple words/ }).click();
    await scan("privacy");
  });
}

test("Today card, Progress page and reading settings (plan 4.2)", async ({ page }) => {
  await join(page);
  await install(page);
  await openChapter(page);
  await page.getByRole("button", { name: /^Quiz/ }).click();
  await page.getByLabel("जड़ से पानी खींचना").check();
  await page.getByRole("button", { name: "Check", exact: true }).click();
  await page.getByRole("button", { name: "Home" }).click();
  // 2 flashcards and 2 quiz questions are new; one wrong first try does not schedule anything yet.
  await expect(page.getByRole("region", { name: "Today" })).toContainText("Practise 4 questions");
  const today = page.getByRole("region", { name: "Today" });
  // The chapter being studied is at the top, with its next unfinished step on the one gold button.
  await page.locator(".hero").getByRole("button", { name: /^Continue/ }).click();
  await expect(page).toHaveURL(/#\/chapter\/how-plants-make-food\/(read|map|cards|quiz)/);
  await page.getByRole("button", { name: "Progress", exact: true }).click();
  await expect(page.getByRole("heading", { name: /^Progress: \d+ minutes?$/, level: 1 })).toBeVisible();
  await expect(page.locator(".pcard")).toContainText("How plants make food");
  await expect(page.getByRole("group", { name: "Minutes studied each day this week" }).getByRole("button")).toHaveCount(7);
  await expect(page.getByText("Only on this phone. Your progress is not sent to anyone.")).toBeVisible();
  await page.getByRole("button", { name: "You", exact: true }).click();
  await page.getByRole("button", { name: "Reading" }).click();
  await expect(page.getByRole("region", { name: "Preview" })).toBeVisible();
  await page.getByRole("group", { name: "Line spacing" }).getByRole("button", { name: "Wide" }).click();
  await expect(page.locator("html")).toHaveAttribute("data-line", "2");
  await page.getByRole("button", { name: "Appearance" }).click();
  await page.getByLabel("Calm mode").click();
  await expect(page.locator("html")).toHaveAttribute("data-motion", "calm");
});

test("settings on a phone: a list with current values, one page per group, and back returns to the list", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await join(page);
  await page.getByRole("button", { name: "You", exact: true }).click();
  await expect(page).toHaveURL(/#\/settings$/);
  await expect(page.getByRole("heading", { name: "You", level: 1 })).toBeVisible();
  // Each row of the list shows what is set now.
  await expect(page.getByRole("button", { name: "Reading" })).toContainText("Normal text");
  await expect(page.getByRole("button", { name: "Study and practice" })).toContainText("10 new cards a day");
  await expect(page.getByRole("button", { name: "Privacy and data" })).toContainText("Your progress stays on this phone");
  await page.getByRole("button", { name: "Reading" }).click();
  await expect(page).toHaveURL(/#\/settings\/reading$/);
  await expect(page.getByRole("heading", { name: "Reading", level: 1 })).toBeVisible();
  await page.getByRole("button", { name: "Back to You" }).click();
  await page.getByRole("button", { name: "Appearance" }).click();
  await expect(page).toHaveURL(/#\/settings\/look$/);
  await page.getByLabel("Calm mode").click();
  await expect(page.locator("html")).toHaveAttribute("data-motion", "calm");
  await page.getByRole("button", { name: "Back to You" }).click();
  await expect(page).toHaveURL(/#\/settings$/);
  await expect(page.getByRole("button", { name: "Reading" })).toBeVisible();
  // The same page opened wide shows the list and the first group side by side.
  await page.setViewportSize({ width: 1280, height: 900 });
  await expect(page.getByRole("heading", { name: "Appearance", level: 2 })).toBeVisible();
  await expect(page.getByRole("button", { name: "Appearance" })).toHaveAttribute("aria-current", "page");
});

test("light, dark or same as the phone: the choice wins over the phone, and is right from the first drawing", async ({ page }) => {
  await page.emulateMedia({ colorScheme: "light" });
  await page.setViewportSize({ width: 390, height: 844 });
  await join(page);
  const html = page.locator("html");
  await expect(html).toHaveAttribute("data-theme", "light");
  await page.goto("/#/settings/look");
  await page.getByRole("button", { name: "Dark", exact: true }).click();
  await expect(html).toHaveAttribute("data-theme", "dark");
  // The theme when the page body first appears, before the app has started.
  await page.addInitScript(() => {
    new MutationObserver((_, seen) => {
      if (!document.body) return;
      (window as unknown as { first?: string }).first = document.documentElement.dataset.theme;
      seen.disconnect();
    }).observe(document, { childList: true, subtree: true });
  });
  await page.reload();
  expect(await page.evaluate(() => (window as unknown as { first?: string }).first)).toBe("dark");
  await page.getByRole("button", { name: "Same as the phone" }).click();
  await expect(html).toHaveAttribute("data-theme", "light");
  await page.emulateMedia({ colorScheme: "dark" });
  await expect(html).toHaveAttribute("data-theme", "dark");
});

test("Continue with Google: a server without keys says so, and a good answer signs the student in", async ({ page }) => {
  await page.goto("/");
  // The studio sends the browser back to the app: first with an error, then with a one-time code.
  let answer = "error=provider_off&provider=google";
  await page.route("**/v1/auth/oauth/google/start**", (route) => route.fulfill({ status: 302, headers: { location: `http://localhost:5105/#/oauth?provider=google&${answer}` } }));
  await page.getByRole("button", { name: "Continue with Google" }).click();
  await expect(page.getByRole("alert")).toContainText("Google sign-in is not set up on this server yet");
  await page.getByRole("button", { name: "Back to sign in" }).click();
  await expect(page.getByRole("button", { name: "Continue with Microsoft" })).toBeVisible();

  // The exchange: the studio's answer for this student, as POST /v1/auth/login would give it.
  const signedIn = JSON.stringify(await (await page.request.post("http://localhost:8102/v1/auth/login", { data: STUDENT })).json());
  const cors = { "access-control-allow-origin": "*", "access-control-allow-headers": "*" };
  let exchanged = "";
  await page.route("**/v1/auth/oauth/exchange", (route) => {
    if (route.request().method() === "OPTIONS") return route.fulfill({ status: 204, headers: cors });
    exchanged = route.request().postData() ?? "";
    return route.fulfill({ status: 200, headers: { ...cors, "content-type": "application/json" }, body: signedIn });
  });
  answer = "code=abcdefghijklmnopqrstuvwxyz0123";
  await page.getByRole("button", { name: "Continue with Google" }).click();
  await expect(page.getByRole("heading", { name: /How plants make food/i })).toBeVisible();
  expect(JSON.parse(exchanged)).toEqual({ code: "abcdefghijklmnopqrstuvwxyz0123" });
});

test("sign-in: a wrong password is refused, a temporary password must be replaced, no class says so", async ({ page }) => {
  await page.goto("/");
  await signIn(page, STUDENT.email, "not my password at all");
  await expect(page.getByRole("alert")).toHaveText("That email address and password do not match.");

  await signIn(page, "lonely@school.example", "green leaves cook sunlight");
  await expect(page.getByRole("heading", { name: "You are not in a class yet" })).toBeVisible();
  await page.getByRole("button", { name: "Sign out" }).click();

  await signIn(page, "new@school.example", "temp-pass-1234");
  await expect(page.getByRole("heading", { name: "Choose your own password" })).toBeVisible();
  await page.getByLabel("Temporary or current password").fill("temp-pass-1234");
  await page.getByLabel("New password", { exact: true }).fill("my own long password");
  await page.getByLabel("New password again").fill("my own long passwrd");
  await page.getByRole("button", { name: "Save password" }).click();
  await expect(page.getByRole("alert")).toHaveText("The two new passwords are not the same.");
  await page.getByLabel("New password again").fill("my own long password");
  await page.getByRole("button", { name: "Save password" }).click();
  await expect(page.getByRole("button", { name: "You", exact: true })).toBeVisible();
});

test("forgot password: the request never says whether the account exists, and the emailed link sets a new password", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Forgot password?" }).click();
  await page.getByLabel("Email", { exact: true }).fill("forgot@school.example");
  await page.getByRole("button", { name: "Send the link" }).click();
  await expect(page.getByText(/If an account uses that email address/)).toBeVisible();

  await page.goto("/#/reset?token=short");
  await expect(page.getByRole("alert")).toContainText("This reset link is not complete");

  await page.goto("/#/reset?token=stub-reset-token-0123456789");
  await page.getByLabel("New password", { exact: true }).fill("a brand new password");
  await page.getByLabel("New password again").fill("a brand new password");
  await page.getByRole("button", { name: "Save password" }).click();
  await expect(page.getByText("Your password is changed. Sign in with it now.")).toBeVisible();
  await page.getByRole("button", { name: "Sign in" }).click();
  await signIn(page, "forgot@school.example", "a brand new password");
  await expect(page.getByRole("button", { name: "You", exact: true })).toBeVisible();
});

test("brand name comes from brand.json", async ({ page }) => {
  const brand = JSON.parse(readFileSync("../../contracts/brand.json", "utf-8")) as { name: string; badge: string };
  await page.goto("/");
  // The sign-in screen shows the name and the badge in its own header.
  await expect(page.locator(".login-brand strong")).toHaveText(brand.name);
  await expect(page.locator(".login-brand .ai-badge")).toHaveText(brand.badge);
  // Once signed in, the app bar carries the same name.
  await signIn(page);
  await expect(page.locator(".topbar .brand")).toHaveText(brand.name + brand.badge);
  await expect(page.locator(".topbar .brand")).toHaveAccessibleName(brand.name);
});

test("daily review offline: flashcards, quiz with misconception notes, map memory test; no new network calls (plan 6.1)", async ({ page, context }) => {
  await join(page);
  await install(page);
  await openChapter(page);
  await context.setOffline(true);
  const log = track(page);

  // Memory test: hide labels, reveal one, say it was remembered; it joins the review schedule.
  await page.getByRole("button", { name: /^Mind map/ }).click();
  await page.getByRole("button", { name: "Test me" }).click();
  await page.evaluate(() => { location.hash = "#/chapter/how-plants-make-food/map?node=place"; });
  await page.getByRole("button", { name: "Show the word" }).click();
  await page.getByRole("button", { name: "I knew it" }).click();
  await expect(page.getByText("Saved. It will come back in your practice.")).toBeVisible();
  await page.getByRole("button", { name: "Close the mind map" }).click();

  await page.getByRole("button", { name: "Home" }).click();
  const today = page.getByRole("region", { name: "Today" });
  await expect(today).toContainText("Practise 4 questions");
  await today.getByRole("button", { name: /^Practise 4 questions/ }).click();
  await expect(page).toHaveURL(/#\/review$/);
  await expect(page.getByRole("heading", { name: "Today's review" })).toBeVisible();
  await expect(page.getByText("1 of 4")).toBeVisible();

  // First card: answer hidden until asked, then two choices.
  await expect(page.locator(".flip-card")).toContainText("प्रकाश संश्लेषण");
  await expect(page.locator(".flip-card")).not.toContainText("पौधे का धूप से भोजन बनाना");
  await page.getByRole("button", { name: "Show answer" }).click();
  await expect(page.locator(".face-back")).toContainText("पौधे का धूप से भोजन बनाना");
  const ratings = page.getByRole("group", { name: "How well did you remember?" });
  await expect(ratings.getByRole("button", { name: "Still learning" })).toBeVisible();
  await expect(ratings.getByRole("button", { name: "I know it" })).toBeFocused();
  await page.setViewportSize({ width: 390, height: 844 });
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
  await picture(page, "screenshots/review-phone-390.png");
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.keyboard.press("2"); // I know it, by keyboard

  await page.getByRole("button", { name: "Show answer" }).click();
  await ratings.getByRole("button", { name: "I know it" }).click();

  // Quiz: one attempt, then the note for the chosen wrong answer, and when it comes back.
  await page.getByLabel("जड़ से पानी खींचना").check();
  await page.getByRole("button", { name: "Check", exact: true }).click();
  await expect(page.locator(".result")).toContainText("पानी जड़ से आता है");
  await expect(page.getByText("This question comes back in 1 minute.")).toBeVisible();
  await page.getByRole("button", { name: "Next", exact: true }).click();

  // Work through the rest, including items that come back in the same session, until done.
  const answers: Record<string, string> = { "पत्तियों के हरे पदार्थ का क्या काम है?": "धूप को पकड़ना", "प्रकाश संश्लेषण मुख्य रूप से कहाँ होता है?": "पत्तियों में" };
  const done = page.getByRole("heading", { name: "Done for today" });
  for (let i = 0; i < 12; i++) {
    // Wait for the next card (or the end) to render before reading it.
    await expect(page.getByRole("button", { name: /^(Check|Show answer)$/ }).or(done)).toBeVisible();
    if (await done.isVisible()) break;
    if (await page.getByRole("button", { name: "Show answer" }).isVisible()) {
      await page.getByRole("button", { name: "Show answer" }).click();
      await ratings.getByRole("button", { name: "I know it" }).click();
      continue;
    }
    const stem = (await page.locator(".quiz-stem").textContent())?.trim() ?? "";
    await page.getByLabel(answers[stem]).check();
    await page.getByRole("button", { name: "Check", exact: true }).click();
    await page.getByRole("button", { name: "Next", exact: true }).click();
  }
  await expect(page.getByRole("heading", { name: "Done for today" })).toBeVisible();
  await expect(page.getByText(/Reviewed: \d+\. Marked Again: 1\./)).toBeVisible();

  // Today is clear; the schedule is on the device.
  await page.getByRole("button", { name: "Back to home" }).click();
  await expect(page.getByRole("region", { name: "Today" })).not.toContainText("Practise");
  const rows = await page.evaluate(() => new Promise<{ itemId: string; due: number }[]>((resolve) => {
    const open = indexedDB.open("alp");
    open.onsuccess = () => {
      const req = open.result.transaction("reviews").objectStore("reviews").getAll();
      req.onsuccess = () => resolve(req.result);
    };
  }));
  expect(rows.map((r) => r.itemId).sort()).toEqual(["card:card-chlorophyll", "card:card-photosynthesis", "node:place", "quiz:quiz-chlorophyll-role", "quiz:quiz-where-happens"]);
  for (const r of rows.filter((x) => !x.itemId.startsWith("node:"))) expect(r.due).toBeGreaterThan(Date.now() + 12 * 3600_000);

  // Progress is never sent, so studying offline tries nothing new. The two existing background checks are allowed: the reply
  // poll, and the class-index update check that runs whenever the connection state changes (here: going offline).
  const other = log.filter((r) => !/\/v1\/public\/classes\/[A-Z0-9]+\/replies|\/v1\/classes\/[A-Z0-9]+$/.test(r.url()));
  expect(other.map((r) => r.url())).toEqual([]);
});

test("tutor styles: skip a hint to the answer, then check my understanding (plan 6.13)", async ({ page }) => {
  const sent: { mode: string; question: string; history?: { role: string }[] }[] = [];
  page.on("request", (r) => {
    if (r.url().endsWith("/v1/tutor/ask")) sent.push(r.postDataJSON());
  });
  await join(page);
  await install(page);
  await openChapter(page);
  await page.getByRole("button", { name: /Explain simply/ }).click();
  await page.getByRole("dialog", { name: "How should I help?" }).getByRole("button", { name: /Give me hints/ }).click();
  // A stored answer exists for this question, but hint mode asks the tutor instead of showing the full answer.
  await page.getByLabel("Your question").fill("क्लोरोफिल क्या है?");
  await page.getByRole("button", { name: "Send", exact: true }).click();
  const log = page.getByRole("log", { name: "Conversation" });
  await log.getByRole("button", { name: "Show me the answer" }).click();
  await expect(log.getByText("Show me the answer.")).toBeVisible();
  await expect(log.getByText("From your chapter").last()).toBeVisible(); // plain mode may use the stored answer
  await log.getByRole("button", { name: "Test me" }).last().click();
  await expect(log.getByText("Check my understanding of this.")).toBeVisible();
  await expect(page.getByLabel("Your answer to the tutor's question")).toBeVisible();
  await page.getByLabel("Your answer to the tutor's question").fill("पत्तियों का हरा पदार्थ");
  await page.getByRole("button", { name: "Send", exact: true }).click();
  await expect(page.getByLabel("Your question")).toBeVisible();
  expect(sent.map((r) => r.mode)).toEqual(["guided_hints", "check_understanding", "check_understanding"]);
  expect(sent[2].history?.length).toBeGreaterThanOrEqual(4); // the tutor sees its own question and the learner's answer
});

test("Progress counts what was practised, and a topic opens its cards (UI §9)", async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 800 });
  await join(page);
  await install(page);
  await page.goto("/#/chapter/how-plants-make-food/cards");
  await page.getByRole("button", { name: /show answer|flip/i }).first().click();
  await page.getByRole("button", { name: /^(Again|Still learning)/ }).first().click();
  await page.goto("/#/progress");
  const week = page.getByRole("listitem").filter({ hasText: "questions practised" });
  await expect(week).toContainText("1");
  await expect(page.getByText(/About \d of \d cards/)).toBeVisible();
  // The card rated "again" is offered by its word.
  const card = page.locator(".pcard").filter({ hasText: "How plants make food" });
  await expect(card).toContainText("Needs practice");
  await card.getByRole("button", { name: "Practise" }).click();
  await expect(page).toHaveURL(/\/cards\?only=practise/);
  await expect(page.getByText(/1 \/ 1|1 of 1/).first()).toBeVisible();
});

test("a teacher reply stays unread until it is on the screen", async ({ page }) => {
  await join(page);
  await install(page);
  await openChapter(page);
  await page.reload();
  const dot = page.getByLabel("1 new teacher replies");
  // Being in the chapter, with the reply off the screen, does not count as reading it.
  await expect(dot.first()).toBeAttached({ timeout: 15000 });
  await page.reload();
  await expect(dot.first()).toBeAttached({ timeout: 15000 });
  await page.goto("/#/chapter/how-plants-make-food/teacher");
  await expect(page.getByText("हम अगली कक्षा में इसे देखेंगे")).toBeInViewport({ timeout: 15000 });
  // Marked by being on the screen, a moment after it appears.
  await expect(page.locator("[data-unseen]")).toHaveCount(0);
  await page.goto("/#/chapter/how-plants-make-food/ask");
  await expect(page.getByLabel("Your question")).toBeVisible();
  await expect(dot).toHaveCount(0);
});

test("Ask about this sends the whole sentence", async ({ page }) => {
  await join(page);
  await install(page);
  await openChapter(page);
  const sentence = page.locator("#para-p002 [data-sentence]").first();
  const words = (await sentence.innerText()).trim();
  await sentence.click();
  await page.getByRole("group", { name: "What to do with this sentence" }).getByRole("button", { name: "Ask", exact: true }).click();
  const sent = page.waitForRequest((r) => r.method() === "POST" && r.url().includes(":8104/"));
  await page.getByRole("button", { name: "Explain this" }).click();
  expect((await sent).postDataJSON().question).toContain(words);
});

test("Back closes an open panel and stays on the screen", async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 800 });
  await join(page);
  await install(page);
  const url = page.url();
  await openMenu(page);
  await expect(page.getByRole("dialog")).toBeVisible();
  await page.goBack();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  expect(page.url()).toBe(url);
});
