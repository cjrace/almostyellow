import {
  test,
  expect,
  goatcounterEvents as events,
  goatcounterHits as hits,
} from "../playwright";

// Clicks on links to other sites send outbound:<hostname><path>. The stub in
// tests/playwright.ts records event names apart from page paths.

// Stops the browser leaving the page, so the test sees only what was sent
async function blockNavigation(page: import("@playwright/test").Page) {
  await page.evaluate(() => {
    document.addEventListener("click", (e) => {
      e.preventDefault();
    });
  });
}

test.describe("outbound link events", () => {
  test("sends the site and path when an external link is clicked", async ({
    page,
  }) => {
    await page.goto("/");
    await expect.poll(() => hits(page)).toEqual(["/"]);
    await blockNavigation(page);
    await page
      .locator('a[href="https://github.com/cjrace/almostyellow"]')
      .first()
      .dispatchEvent("click");
    await expect
      .poll(() => events(page))
      .toEqual(["outbound:github.com/cjrace/almostyellow"]);
    expect(await hits(page)).toEqual(["/"]);
  });

  test("counts a middle click, but not a right click", async ({ page }) => {
    await page.goto("/");
    await expect.poll(() => hits(page)).toEqual(["/"]);
    const link = page
      .locator('a[href="https://github.com/cjrace/almostyellow"]')
      .first();
    await link.dispatchEvent("auxclick", { button: 2 });
    expect(await events(page)).toEqual([]);
    await link.dispatchEvent("auxclick", { button: 1 });
    await expect
      .poll(() => events(page))
      .toEqual(["outbound:github.com/cjrace/almostyellow"]);
  });

  test("sends nothing for an internal link", async ({ page }) => {
    await page.goto("/");
    await expect.poll(() => hits(page)).toEqual(["/"]);
    await page.getByRole("link", { name: /^Tools/ }).click();
    await expect(page).toHaveURL("/tools");
    await expect.poll(() => hits(page)).toEqual(["/", "/tools"]);
    expect(await events(page)).toEqual([]);
  });

  test("sends nothing from the word counter", async ({ page }) => {
    await page.goto("/tools/word-counter");
    await expect.poll(() => hits(page)).toEqual(["/tools/word-counter"]);
    await blockNavigation(page);
    await page
      .locator('a[href="https://github.com/cjrace/almostyellow"]')
      .first()
      .dispatchEvent("click");
    expect(await events(page)).toEqual([]);
  });
});
