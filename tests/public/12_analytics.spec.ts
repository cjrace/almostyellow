import type { Page } from "@playwright/test";
import { test, expect } from "../playwright";

// The GoatCounter script is stubbed in tests/playwright.ts, which records the
// paths it is asked to count.
const hits = (page: Page) =>
  page.evaluate(
    () =>
      (window as unknown as { __goatcounterHits?: string[] })
        .__goatcounterHits ?? [],
  );

test.describe("page view analytics", () => {
  test("counts a direct load once, without the query string", async ({
    page,
  }) => {
    await page.goto("/cocktails?filter=secret#top");
    await expect.poll(() => hits(page)).toEqual(["/cocktails"]);
  });

  test("counts each client-side navigation once", async ({ page }) => {
    await page.goto("/");
    await expect.poll(() => hits(page)).toEqual(["/"]);
    await page.getByRole("link", { name: /^Tools/ }).click();
    await expect(page).toHaveURL("/tools");
    await expect.poll(() => hits(page)).toEqual(["/", "/tools"]);
  });

  test("counts the word counter as a plain page view only", async ({
    page,
  }) => {
    await page.goto("/tools/word-counter?method=unicode");
    await expect.poll(() => hits(page)).toEqual(["/tools/word-counter"]);
    await page.getByLabel("Your text").fill("private-counter-analytics-9d1e3");
    // Typing and changing method sends nothing more
    await page
      .getByLabel("Counting method", { exact: true })
      .selectOption("legacy");
    await expect(page).toHaveURL(/\/tools\/word-counter/);
    expect(await hits(page)).toEqual(["/tools/word-counter"]);
  });

  test("leaves out the admin pages", async ({ page }) => {
    await page.goto("/admin/login");
    await expect(page).toHaveURL(/\/admin\/login/);
    expect(await hits(page)).toEqual([]);
  });
});
