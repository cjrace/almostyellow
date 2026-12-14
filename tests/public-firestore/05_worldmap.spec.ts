import { test, expect, type Page } from "../playwright";
import { regions } from "../../src/worldmap/shapes";

// The admin world map test adds countries while these run, so these look for
// the fixture countries by name rather than counting them

function map(page: Page) {
  return page.getByRole("img", { name: /World map of the countries/ });
}

function list(page: Page, heading: string | RegExp) {
  return page
    .locator("div")
    .filter({ has: page.getByRole("heading", { name: heading }) })
    .last();
}

test.describe("A visitor to the world map", () => {
  test("sees who has been where, on the map and in a list", async ({
    page,
  }) => {
    await page.goto("/");
    await Promise.all([
      page.waitForURL("/worldmap"),
      page.getByRole("link", { name: "Where we've been" }).click(),
    ]);

    await expect(page).toHaveTitle("World map | Almost Yellow");
    await expect(page.locator("h1")).toHaveText("Where we've been");
    await expect(map(page)).toBeVisible();

    // The legend names each style, not only its colour
    for (const label of ["Both of us", "Cam only", "Laura only"]) {
      await expect(
        page.getByRole("listitem").filter({ hasText: label }).first(),
      ).toBeVisible();
    }
    await expect(
      page.getByRole("listitem").filter({ hasText: "Not visited" }),
    ).toBeVisible();

    await page.getByText("List", { exact: true }).click();
    await expect(page).toHaveURL("/worldmap?show=list");
    await expect(map(page)).toBeHidden();
    await expect(list(page, /^Both of us/)).toContainText("France");
    await expect(list(page, /^Cam only/)).toContainText("Peru");
    await expect(list(page, /^Cam only/)).toContainText("San Marino");
    await expect(list(page, /^Laura only/)).toContainText("Japan");
  });

  test("can look at one person's countries, and share that view", async ({
    page,
  }) => {
    await page.goto("/worldmap");
    await page.getByText("Laura", { exact: true }).click();

    await expect(page).toHaveURL("/worldmap?view=laura");
    await expect(map(page)).toHaveAttribute("data-view", "laura");
    await page.getByText("List", { exact: true }).click();
    await expect(page).toHaveURL("/worldmap?view=laura&show=list");
    await expect(
      page.getByRole("heading", { name: "Laura's countries" }),
    ).toBeVisible();
    const laura = list(page, /^Laura has been to/);
    await expect(laura).toContainText("France");
    await expect(laura).toContainText("Japan");
    await expect(laura).not.toContainText("Peru");

    // Both choices survive a reload, as they are in the address
    await page.reload();
    await expect(page.getByRole("radio", { name: "Laura" })).toBeChecked();
    await expect(page.getByRole("radio", { name: "List" })).toBeChecked();

    await page.getByText("Combined", { exact: true }).click();
    await expect(page).toHaveURL("/worldmap?show=list");
    await expect(
      page.getByRole("heading", { name: "The countries we've been to" }),
    ).toBeVisible();
  });

  test("can still pick a country after looking at the list", async ({
    page,
  }) => {
    await page.goto("/worldmap?show=list");
    await page.getByText("Map", { exact: true }).click();
    await expect(page).toHaveURL("/worldmap");
    await map(page).locator('[data-code="BR"]').click();
    await expect(page.locator("#wm-details")).toHaveText(
      "Brazil: Laura has been",
    );
  });

  test("still has one person's view after going back", async ({ page }) => {
    await page.goto("/worldmap");
    await page.getByText("Laura", { exact: true }).click();
    await expect(page).toHaveURL("/worldmap?view=laura");

    await page.getByRole("link", { name: "Home", exact: true }).first().click();
    await page.waitForURL("/");
    await page.goBack();

    await expect(page).toHaveURL("/worldmap?view=laura");
    await expect(map(page)).toHaveAttribute("data-view", "laura");
    await expect(page.getByRole("radio", { name: "Laura" })).toBeChecked();
  });

  test("an unknown view in the address shows everyone", async ({ page }) => {
    await page.goto("/worldmap?view=bob");
    await expect(page.getByRole("radio", { name: "Combined" })).toBeChecked();
    await expect(map(page)).toHaveAttribute("data-view", "combined");
  });

  test("can zoom in and out of the map", async ({ page }) => {
    await page.goto("/worldmap");
    await page.getByText("Europe", { exact: true }).click();
    const width = async () => (await map(page).boundingBox())?.width ?? 0;
    const whole = await width();
    const zoomIn = page.getByRole("button", { name: "Zoom in" });
    const zoomOut = page.getByRole("button", { name: "Zoom out" });
    await expect(zoomOut).toHaveAttribute("aria-disabled", "true");

    await zoomIn.click();
    await expect.poll(width).toBeCloseTo(whole * 2, 0);
    await zoomIn.click();
    await expect.poll(width).toBeCloseTo(whole * 4, 0);
    await expect(zoomIn).toHaveAttribute("aria-disabled", "true");

    await zoomOut.click();
    await zoomOut.click();
    await expect.poll(width).toBeCloseTo(whole, 0);
  });

  test("on a phone, sees a map to swipe along, above the fold @phone", async ({
    page,
  }) => {
    await page.goto("/worldmap");
    const frame = page.getByRole("region", { name: /^Map/ });
    await expect(frame).toBeInViewport({ ratio: 1 });
    // Twice as wide as its frame, and starting in the middle
    await expect
      .poll(() =>
        frame.evaluate((element) => [
          Math.round(element.scrollWidth / element.clientWidth),
          Math.round(element.scrollLeft / element.clientWidth),
        ]),
      )
      .toEqual([2, 1]);

    // Sideways it uses the whole width and shows the whole world
    const size = page.viewportSize();
    if (!size) throw new Error("No viewport");
    await page.setViewportSize({ width: size.height, height: size.width });
    await expect
      .poll(() =>
        frame.evaluate((element) => [
          element.clientWidth / document.documentElement.clientWidth > 0.9,
          element.scrollWidth === element.clientWidth,
          element.scrollHeight === element.clientHeight,
        ]),
      )
      .toEqual([true, true, true]);
  });

  test("can tap a country to see who has been", async ({ page }) => {
    await page.goto("/worldmap");
    const details = page.locator("#wm-details");
    await expect(details).toHaveText(
      "Point at or tap a country to see who has been.",
    );

    await map(page).locator('[data-code="BR"]').click();
    await expect(details).toHaveText("Brazil: Laura has been");

    await map(page).locator('[data-code="AU"]').click();
    await expect(details).toHaveText("Australia: neither of us has been yet");
  });

  test("still sees who has been in one person's view", async ({ page }) => {
    // Brazil is blank in Cam's view, but the details still say Laura has been
    await page.goto("/worldmap?view=cam");
    const brazil = map(page).locator('path[data-code="BR"]');
    await expect(brazil).toHaveAttribute("data-status", "laura");
    const blank = await map(page)
      .locator('path[data-code="AU"]')
      .evaluate((path) => getComputedStyle(path).fill);
    await expect(brazil).toHaveCSS("fill", blank);
    await brazil.click();
    await expect(page.locator("#wm-details")).toHaveText(
      "Brazil: Laura has been",
    );
  });

  test("can zoom into Europe and tap a country too small for the world map", async ({
    page,
  }) => {
    await page.goto("/worldmap");
    await page.getByText("Europe", { exact: true }).click();
    await expect(map(page)).toHaveAttribute("viewBox", regions.europe);

    const sanMarino = map(page).locator('circle[data-code="SM"]');
    await expect(sanMarino).toBeVisible();
    await sanMarino.click();
    await expect(page.locator("#wm-details")).toHaveText(
      "San Marino: Cam has been",
    );

    // Nobody has been to Monaco, so it has no dot
    await expect(map(page).locator('circle[data-code="MC"]')).toBeHidden();
  });
});
