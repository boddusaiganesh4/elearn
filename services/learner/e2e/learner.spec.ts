import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page, type Request } from "@playwright/test";
import { mkdirSync, readFileSync } from "node:fs";

const CODE = "K7M2QX";
const ALLOWED = ["localhost:8103", "localhost:8104", "localhost:8102", "localhost:5105"];

function track(page: Page): Request[] {
  const log: Request[] = [];
  page.on("request", (r) => {
    if (r.url().startsWith("http")) log.push(r);
  });
  return log;
}

async function join(page: Page, share = false): Promise<void> {
  await page.goto("/");
  await page.getByLabel("Class code").fill(CODE);
  await page.getByRole("button", { name: "Join class" }).click();
  await page.getByRole("button", { name: share ? "Yes, share" : "No, keep it on my phone" }).click();
  await expect(page.getByRole("heading", { name: /How plants make food/i })).toBeVisible();
}

async function install(page: Page, audio = false): Promise<void> {
  await page.getByRole("button", { name: "Download", exact: true }).click();
  await expect(page.getByText("Ready offline")).toBeVisible({ timeout: 20000 });
  if (audio) {
    await page.getByRole("button", { name: /Download audio/ }).click();
    await expect(page.getByRole("button", { name: /Download audio/ })).toBeHidden({ timeout: 20000 });
  }
}

async function openChapter(page: Page): Promise<void> {
  await page.getByRole("button", { name: "Open", exact: true }).click();
  await expect(page.locator("#para-p003")).toBeVisible();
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
  await expect(page.getByRole("region", { name: "Audio player" })).toContainText("from the chapter pack");

  await page.getByRole("button", { name: /^Quiz/ }).click();
  await page.getByLabel("जड़ से पानी खींचना").check();
  await page.getByRole("button", { name: "Check answer" }).click();
  await expect(page.getByText("पानी जड़ से आता है")).toBeVisible();
  await expect(page.getByRole("button", { name: "Look here" })).toBeVisible();
  await expect(page.getByText("Correct answer")).toHaveCount(0);
  await page.getByRole("button", { name: "Try again" }).click();
  await page.getByLabel("फूल को रंग देना").check();
  await page.getByRole("button", { name: "Check answer" }).click();
  await expect(page.getByText("Correct answer")).toBeVisible();
  await page.getByRole("button", { name: /Back to tools/ }).click();

  await page.getByLabel("Your question").fill("क्लोरोफिल क्या है?");
  await page.getByRole("button", { name: "Ask", exact: true }).click();
  await expect(page.getByText("पत्तियों का हरा पदार्थ है")).toBeVisible();
  await expect(page.getByText("From your chapter")).toBeVisible();
  await page.getByRole("button", { name: "Source 1: paragraph p003" }).first().click();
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
  await expect(page.getByText("Version 2").first()).toBeVisible({ timeout: 15000 });
  const files = log.map((r) => r.url()).filter((u) => u.includes("/packs/")).map((u) => u.split("/packs/")[1]).sort();
  expect(files).toEqual(["how-plants-make-food/2/content.json", "how-plants-make-food/2/manifest.json"]);
});

test("a tampered update fails and the old version stays usable", async ({ page }) => {
  await join(page);
  await install(page);
  await useV2Registry(page, true);
  await page.reload();
  await expect(page.getByText("Update available").first()).toBeVisible({ timeout: 15000 });
  await page.getByRole("button", { name: "Update", exact: true }).click();
  await expect(page.getByRole("alert")).toContainText("Download failed");
  await expect(page.getByText("Version 1").first()).toBeVisible();
  await openChapter(page);
});

test("progress sharing is off by default and quiz answers create no upload", async ({ page }) => {
  const log = track(page);
  await join(page);
  await install(page);
  await openChapter(page);
  await page.getByRole("button", { name: /^Quiz/ }).click();
  await page.getByLabel("धूप को पकड़ना").check();
  await page.getByRole("button", { name: "Check answer" }).click();
  await expect(page.getByText("Correct answer")).toBeVisible();
  await page.waitForTimeout(500);
  expect(log.filter((r) => r.url().includes("/v1/events"))).toHaveLength(0);
});

test("outbox: offline quiz answers reach the stub once and replays are duplicates", async ({ page, context, request }) => {
  const posts: { events: { eventId: string }[] }[] = [];
  page.on("request", (r) => {
    if (r.method() === "POST" && r.url().includes("/v1/events")) posts.push(r.postDataJSON());
  });
  await join(page, true);
  await install(page);
  await context.setOffline(true);
  await openChapter(page);
  await page.getByRole("button", { name: /^Quiz/ }).click();
  await page.getByLabel("धूप को पकड़ना").check();
  await page.getByRole("button", { name: "Check answer" }).click();
  await expect(page.getByText("Correct answer")).toBeVisible();
  await context.setOffline(false);
  const sent = page.waitForResponse((r) => r.url().includes("/v1/events") && r.request().method() === "POST", { timeout: 15000 });
  await page.evaluate(() => window.dispatchEvent(new Event("online")));
  await sent;
  const batch = posts[posts.length - 1];
  const replay = await request.post("http://localhost:8102/v1/events", { data: batch });
  const body = await replay.json();
  expect(body.accepted).toBe(0);
  expect(body.duplicates).toBe(batch.events.length);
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
  await page.getByRole("button", { name: "Ask", exact: true }).click();
  await expect(page.getByText("यह बात इस अध्याय में नहीं है")).toBeVisible();
  await page.getByRole("button", { name: "Send to teacher" }).click();
  await expect(page.getByRole("dialog")).toContainText("Your name and phone number are never sent");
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
    await page.getByRole("button", { name: "Ask", exact: true }).click();
    await expect(page.getByText(message)).toBeVisible();
  });
}

test("offline question without a stored answer shows chapter parts and can be saved", async ({ page, context }) => {
  await join(page);
  await install(page);
  await openChapter(page);
  await context.setOffline(true);
  await page.getByLabel("Your question").fill("पत्तियों में क्या होता है");
  await page.getByRole("button", { name: "Ask", exact: true }).click();
  await expect(page.getByText("I can't answer this offline")).toBeVisible();
  await page.getByRole("button", { name: "Save question for later" }).click();
  await expect(page.getByRole("button", { name: "Saved", exact: true })).toBeVisible();
});

test("export, delete, import verifies; a tampered file is rejected", async ({ page }) => {
  await join(page);
  await install(page);
  const [download] = await Promise.all([page.waitForEvent("download"), page.getByRole("button", { name: "Share chapter file" }).click()]);
  const path = await download.path();
  await page.getByRole("button", { name: "Settings" }).click();
  await page.getByRole("button", { name: "Delete", exact: true }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Yes, do it" }).click();
  await page.getByRole("button", { name: "Home" }).click();
  await page.locator("#import-file").setInputFiles("../../contracts/fixtures/invalid-hash-mismatch.zip");
  await expect(page.getByText("could not be checked")).toBeVisible();
  await page.locator("#import-file").setInputFiles(path);
  await expect(page.getByText("Installed How plants make food.")).toBeVisible();
  await page.getByRole("button", { name: "Open", exact: true }).first().click();
  await expect(page.locator("#para-p003")).toBeVisible();
});

test("preview screens make no network requests", async ({ page }) => {
  await join(page);
  await install(page);
  await openChapter(page);
  await page.waitForLoadState("networkidle");
  await page.waitForTimeout(800);
  const log = track(page);
  for (const name of [/^Audio dialogue/, /^Subject atlas/, /^Glossary Commons/]) {
    await page.getByRole("button", { name }).click();
    await expect(page.getByText(/Preview, sample content/)).toBeVisible();
    await page.getByRole("button", { name: /Back to tools/ }).click();
  }
  expect(log.map((r) => r.url())).toEqual([]);
});

test("voice-only mode and English help ladder", async ({ page }) => {
  await join(page);
  await install(page);
  await openChapter(page);
  await page.getByRole("button", { name: /^Voice-only mode/ }).click();
  for (const n of ["Play", "Back a sentence", "Next sentence"]) await expect(page.getByRole("button", { name: n, exact: true })).toBeVisible();
  await expect(page.getByRole("button", { name: "Ask by voice", exact: true })).toBeVisible();
  await page.getByRole("button", { name: /Back to tools/ }).click();
  await page.getByRole("button", { name: /^English help/ }).click();
  await page.getByLabel(/Level 1/).click();
  await expect(page.getByLabel(/Level 1/)).toBeChecked();
  await page.getByRole("button", { name: /Back to tools/ }).click();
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

test("layouts at 1280, 900 and 390 px, with screenshots", async ({ page }) => {
  mkdirSync("screenshots", { recursive: true });
  await join(page);
  await install(page);
  await openChapter(page);
  await expect(page.locator(".panel-ask")).toBeVisible();
  await expect(page.locator(".panel-study")).toBeVisible();
  await page.screenshot({ path: "screenshots/desktop-1280.png" });
  await page.setViewportSize({ width: 900, height: 900 });
  await expect(page.locator(".panel-ask")).toBeVisible();
  await expect(page.locator(".panel-study")).toBeHidden();
  await page.screenshot({ path: "screenshots/tablet-900.png" });
  await page.setViewportSize({ width: 390, height: 800 });
  await expect(page.locator(".panel-chapter")).toBeVisible();
  await expect(page.locator(".panel-ask")).toBeHidden();
  const tabs = page.getByRole("navigation", { name: "Chapter areas" });
  for (const n of ["Chapter", "Ask", "Study"]) await expect(tabs.getByRole("button", { name: n })).toBeVisible();
  await page.screenshot({ path: "screenshots/phone-390.png" });
  await tabs.getByRole("button", { name: "Study" }).click();
  await page.getByRole("button", { name: "Listen", exact: false }).first().click();
  await tabs.getByRole("button", { name: "Chapter" }).click();
  await expect(page.getByRole("region", { name: "Audio player" })).toBeVisible();
  await page.screenshot({ path: "screenshots/phone-player.png" });
});

for (const scheme of ["light", "dark"] as const) {
  test(`axe: zero serious or critical violations on every route (${scheme})`, async ({ page }) => {
    await page.emulateMedia({ colorScheme: scheme });
    const scan = async (label: string) => {
      const res = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag22aa"]).analyze();
      const bad = res.violations.filter((v) => v.impact === "serious" || v.impact === "critical");
      expect(bad.map((v) => `${label}: ${v.id} ${v.nodes.map((n) => n.target.join(" ")).join(" | ")}`)).toEqual([]);
    };
    await page.goto("/");
    await scan("join");
    await page.getByLabel("Class code").fill(CODE);
    await page.getByRole("button", { name: "Join class" }).click();
    await scan("share prompt");
    await page.getByRole("button", { name: "No, keep it on my phone" }).click();
    await install(page);
    await scan("home");
    await openChapter(page);
    await scan("reader");
    await page.getByRole("button", { name: /^प्रकाश संश्लेषण/ }).first().click();
    await scan("glossary");
    await page.keyboard.press("Escape");
    for (const tile of [/^Quiz/, /^Mind map/, /^Flashcards/, /^Key terms/, /^Summary/, /^Voice-only/, /^English help/, /^Audio dialogue/]) {
      await page.getByRole("button", { name: tile }).click();
      await scan(String(tile));
      await page.getByRole("button", { name: /Back to tools/ }).click();
    }
    await page.getByLabel("Your question").fill("क्लोरोफिल क्या है?");
    await page.getByRole("button", { name: "Ask", exact: true }).click();
    await expect(page.getByText("From your chapter")).toBeVisible();
    await scan("ask");
    await page.getByRole("button", { name: "Settings" }).click();
    await scan("settings");
    await page.getByRole("button", { name: "Privacy" }).first().click();
    await scan("privacy");
  });
}

test("brand name comes from brand.json", async ({ page }) => {
  const brand = JSON.parse(readFileSync("../../contracts/brand.json", "utf-8")) as { name: string };
  await page.goto("/");
  await expect(page.locator(".brand")).toHaveText(brand.name);
});
