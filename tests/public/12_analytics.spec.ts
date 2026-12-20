import {
  test,
  expect,
  goatcounterEvents as events,
  goatcounterHits as hits,
  goatcounterQueries as queries,
} from "../playwright";

// The GoatCounter script is stubbed in tests/playwright.ts, which records the
// paths it is asked to count.

test.describe("page view analytics", () => {
  test("counts a direct load once, without the query string", async ({
    page,
  }) => {
    await page.goto("/cocktails?filter=secret#top");
    await expect.poll(() => hits(page)).toEqual(["/cocktails"]);
    expect(await queries(page)).toEqual([""]);
  });

  test("never sends the room code in an online Uno link", async ({ page }) => {
    await page.goto("/games/uno?room=ABC123");
    await expect.poll(() => hits(page)).toEqual(["/games/uno"]);
    expect(await queries(page)).toEqual([""]);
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
    expect(await events(page)).toEqual([]);
  });

  test("leaves out the admin pages", async ({ page }) => {
    await page.goto("/admin/login");
    await expect(page).toHaveURL(/\/admin\/login/);
    expect(await hits(page)).toEqual([]);
  });
});
