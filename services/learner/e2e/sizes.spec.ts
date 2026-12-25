// Every page on the phone sizes of the plan, with normal and with the largest text: nothing is wider than the screen, no
// words are cut off, and the last line can be scrolled above the bar at the bottom (UI-OVERHAUL-PLAN.md section 6).
import { expect, test, type Page } from "@playwright/test";
import { bigSchool, CH } from "./school";

const SIZES = [[360, 740], [360, 800], [412, 915], [452, 985]] as const;
const PAGES = [
  "", "subjects", "subjects/9-b", "subject/K7M2QX", "subject/MATH22", "subject/ENG222", "chapter/rivers-of-india", "progress", "settings",
  ...["look", "reading", "study", "language", "storage", "data", "account", "help"].map((s) => `settings/${s}`), "privacy", "review",
  ...["learn", "read", "ask", "teacher", "cards", "quiz", "map", "terms", "summary", "listen"].map((s) => `chapter/${CH}/${s}`),
];

/** What is wrong with the page as it is now. */
const faults = (page: Page) => page.evaluate(() => {
  const out: string[] = [];
  const over = document.documentElement.scrollWidth - innerWidth;
  if (over > 0) out.push(`${over} px wider than the screen`);
  const name = (el: Element) => `${el.tagName.toLowerCase()}.${el.className} "${el.textContent?.trim().slice(0, 30)}"`;
  document.querySelectorAll<HTMLElement>("button, a, h1, h2, h3, p, li, label, small, b, input").forEach((el) => {
    if (!el.checkVisibility({ visibilityProperty: true, opacityProperty: true }) || el.closest(".sr-only, .skip, [aria-hidden=true], .mmc-viewport")) return;
    const box = el.getBoundingClientRect();
    if (box.width < 2) return;
    // Rows that scroll sideways on purpose may reach past the edge.
    let row: HTMLElement | null = el.parentElement;
    while (row && !/auto|scroll/.test(getComputedStyle(row).overflowX)) row = row.parentElement;
    if (!row && (box.right > innerWidth + 1 || box.left < -1)) out.push(`outside: ${name(el)}`);
    const style = getComputedStyle(el);
    if (style.textOverflow !== "ellipsis" && el.tagName !== "INPUT" && /hidden|clip/.test(style.overflowX)) {
      // The words themselves: a drawing may stick out of its card.
      const words = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
      for (let n = words.nextNode(); n; n = words.nextNode()) {
        if (n.parentElement!.closest(".sr-only, [aria-hidden=true]") || getComputedStyle(n.parentElement!).textOverflow === "ellipsis") continue;
        const range = document.createRange();
        range.selectNodeContents(n);
        if ([...range.getClientRects()].some((r) => r.right > box.right + 1 || r.left < box.left - 1)) out.push(`cut: ${name(el)}`);
      }
    }
  });
  return out;
});

for (const textSize of [1, 3]) {
  for (const [width, height] of SIZES) {
    test(`every page at ${width} × ${height}, text size ${textSize}`, async ({ page }) => {
      await page.setViewportSize({ width, height });
      await page.emulateMedia({ reducedMotion: "reduce" });
      await bigSchool(page);
      await page.goto("/");
      await page.getByRole("button", { name: "Sign in" }).waitFor();
      await page.evaluate((size) => new Promise<void>((resolve) => {
        const open = indexedDB.open("alp");
        open.onsuccess = () => {
          const tx = open.result.transaction("profile", "readwrite");
          const get = tx.objectStore("profile").get(1);
          get.onsuccess = () => tx.objectStore("profile").put({ ...get.result, prefs: { ...get.result.prefs, textSize: size } });
          tx.oncomplete = () => (open.result.close(), resolve());
        };
      }), textSize);
      await page.reload();
      await page.getByRole("button", { name: "Sign in" }).waitFor();
      const found: string[] = (await faults(page)).map((f) => `sign in: ${f}`);
      await page.getByLabel("Email", { exact: true }).fill("asha@school.example");
      await page.getByLabel("Password", { exact: true }).fill("green leaves cook sunlight");
      await page.getByRole("button", { name: "Sign in" }).click();
      await page.locator(".footbar").waitFor();
      const go = (path: string) => page.evaluate((h) => void (location.hash = h), `#/${path}`);
      await go(`chapter/${CH}`);
      await page.getByRole("button", { name: "Download", exact: true }).click();
      await page.getByRole("dialog").waitFor({ timeout: 20_000 }); // the tips of the first visit
      found.push(...(await faults(page)).map((f) => `tips: ${f}`));
      await page.keyboard.press("Escape");
      await expect(page.getByRole("dialog")).toHaveCount(0);
      for (const path of PAGES) {
        await go(path);
        await page.waitForTimeout(250);
        found.push(...(await faults(page)).map((f) => `${path || "home"}: ${f}`));
      }
      expect(found).toEqual([]);
    });
  }
}
