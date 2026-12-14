import { test, expect, type Page } from "../playwright";
import { regions } from "../../src/worldmap/shapes";

// The admin world map test adds countries while these run, so these look for
// the fixture countries by name rather than counting them

function map(page: Page) {
  return page.getByRole("img", { name: /World map of the countries/ });
}

function listPanel(page: Page) {
  return page.getByRole("tabpanel", { name: "List" });
}

// A country's row in the list
function row(page: Page, country: string) {
  return listPanel(page)
    .getByRole("listitem")
    .filter({ hasText: new RegExp(`^${country}`) });
}

// A point on a country itself, for clicking. The middle of its outline may
// be another country's, as the United States' reaches from Guam to Puerto
// Rico.
async function pointOn(page: Page, code: string) {
  const position = await map(page)
    .locator(`path[data-code="${code}"]`)
    .evaluate((path) => {
      const box = path.getBoundingClientRect();
      const middle = { x: box.width / 2, y: box.height / 2 };
      let best: { x: number; y: number } | null = null;
      for (let x = 2; x < box.width; x += 4) {
        for (let y = 2; y < box.height; y += 4) {
          if (document.elementFromPoint(box.x + x, box.y + y) !== path)
            continue;
          const nearer =
            !best ||
            Math.hypot(x - middle.x, y - middle.y) <
              Math.hypot(best.x - middle.x, best.y - middle.y);
          if (nearer) best = { x, y };
        }
      }
      return best;
    });
  if (!position) throw new Error(`Nowhere to click on ${code}`);
  return position;
}

// The Combined, Cam and Laura choice
function whose(page: Page, name: string) {
  return page
    .getByRole("radiogroup", { name: "Which countries" })
    .getByText(name, { exact: true });
}

// Mouse clicks leave the pointer over the map, where its label follows the
// mouse, so this moves it away to see the label a tap leaves
async function moveAway(page: Page) {
  await page.mouse.move(0, 0);
}

async function showRegion(page: Page, region: keyof typeof regions) {
  await page
    .getByRole("combobox", { name: "Part of the world" })
    .selectOption(region);
  await expect(map(page)).toHaveAttribute("viewBox", regions[region]);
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
    // The totals come first, in words for screen readers
    await expect(page.getByTestId("wm-totals")).toContainText("countries");
    await expect(page.getByText(/^We have been to \d+ countries/)).toHaveText(
      /Cam to \d+ and Laura to \d+, \d+ of them both, across \d+ of the 7 continents/,
    );
    await expect(map(page)).toBeVisible();

    // The key names each style, not only its colour
    const key = page.getByRole("list", { name: "Key" });
    for (const label of ["Both of us", "Cam only", "Laura only"]) {
      await expect(
        key.getByRole("listitem").filter({ hasText: label }),
      ).toBeVisible();
    }
    // Land nobody has been to needs no key
    await expect(key.getByRole("listitem")).toHaveCount(3);

    // Only Cam and Laura can change the countries
    await expect(
      page.getByRole("link", { name: "Update countries" }),
    ).toHaveCount(0);

    await page.getByRole("tab", { name: "List" }).click();
    await expect(page).toHaveURL("/worldmap?show=list");
    await expect(map(page)).toBeHidden();
    // Grouped by continent, with who has been in words
    await expect(
      listPanel(page).getByRole("button", { name: /^Europe \(\d+ of \d+\)$/ }),
    ).toBeVisible();
    await expect(row(page, "France")).toContainText("Both");
    await expect(row(page, "Peru")).toContainText("Cam");
    await expect(row(page, "San Marino")).toContainText("Cam");
    await expect(row(page, "Japan")).toContainText("Laura");
    // A steering wheel, with words for screen readers, where Cam has driven
    await expect(row(page, "France")).toContainText("Cam has driven there");
    await expect(row(page, "Peru")).not.toContainText("driven");

    // A continent can be folded away
    await listPanel(page)
      .getByRole("button", { name: /^South America/ })
      .click();
    await expect(row(page, "Peru")).toBeHidden();
    await expect(row(page, "France")).toBeVisible();
  });

  test("can find any country in the list, visited or not", async ({ page }) => {
    await page.goto("/worldmap?show=list");
    const search = listPanel(page).getByLabel("Find a country");

    await search.fill("chile");
    await expect(listPanel(page).getByRole("status")).toHaveText(
      "1 country matches",
    );
    await expect(listPanel(page).getByRole("listitem")).toHaveText(
      "Chile: neither of us has been yet",
    );

    // Accents and case don't matter
    await search.fill("BRAZ");
    await expect(listPanel(page).getByRole("listitem")).toHaveText(
      "Brazil: Laura has been",
    );
    await search.fill("aland isl");
    await expect(listPanel(page).getByRole("listitem")).toHaveText(
      "Åland Islands: neither of us has been yet",
    );

    await search.fill("");
    await expect(row(page, "France")).toBeVisible();
  });

  test("can see where Cam has driven, on the map and in the list", async ({
    page,
  }) => {
    await page.goto("/worldmap");
    await whose(page, "Cam drove").click();
    await expect(page).toHaveURL("/worldmap?view=drove");
    await expect(map(page)).toHaveAttribute("data-view", "drove");
    await expect(page.getByRole("list", { name: "Key" })).toHaveText(
      /^Cam has driven \(\d+\)$/,
    );

    // Cam has driven in the United States, but only been to Peru
    const driven = map(page).locator('path[data-code="US"]');
    const blank = await map(page)
      .locator('path[data-code="PE"]')
      .evaluate((path) => getComputedStyle(path).fill);
    await expect(driven).not.toHaveCSS("fill", blank);
    await driven.click({ position: await pointOn(page, "US") });
    await expect(page.locator("#wm-details")).toHaveText(
      "United States: Cam has been, and driven there",
    );

    await page.getByRole("tab", { name: "List" }).click();
    await expect(
      page.getByRole("heading", { name: "Where Cam has driven" }),
    ).toBeVisible();
    await expect(row(page, "France")).toBeVisible();
    await expect(row(page, "United States")).toBeVisible();
    await expect(row(page, "Peru")).toHaveCount(0);

    await listPanel(page).getByLabel("Find a country").fill("france");
    await expect(listPanel(page).getByRole("listitem")).toHaveText(
      "France: Cam and Laura have both been, and Cam has driven there",
    );
  });

  test("can look at one person's countries, and share that view", async ({
    page,
  }) => {
    await page.goto("/worldmap");
    await whose(page, "Laura").click();

    await expect(page).toHaveURL("/worldmap?view=laura");
    await expect(map(page)).toHaveAttribute("data-view", "laura");
    await page.getByRole("tab", { name: "List" }).click();
    await expect(page).toHaveURL("/worldmap?view=laura&show=list");
    await expect(
      page.getByRole("heading", { name: "Laura's countries" }),
    ).toBeVisible();
    await expect(row(page, "France")).toBeVisible();
    await expect(row(page, "Japan")).toBeVisible();
    await expect(row(page, "Peru")).toHaveCount(0);

    // Both choices survive a reload, as they are in the address
    await page.reload();
    await expect(page.getByRole("radio", { name: "Laura" })).toBeChecked();
    await expect(page.getByRole("tab", { name: "List" })).toHaveAttribute(
      "aria-selected",
      "true",
    );

    await whose(page, "Combined").click();
    await expect(page).toHaveURL("/worldmap?show=list");
    await expect(
      page.getByRole("heading", { name: "The countries we've been to" }),
    ).toBeVisible();
  });

  test("can still pick a country after looking at the list", async ({
    page,
  }) => {
    await page.goto("/worldmap?show=list");
    await page.getByRole("tab", { name: "Map" }).click();
    await expect(page).toHaveURL("/worldmap");
    await map(page).locator('[data-code="BR"]').click();
    await expect(page.locator("#wm-details")).toHaveText(
      "Brazil: Laura has been",
    );
  });

  test("still has one person's view and the region after going back", async ({
    page,
  }) => {
    await page.goto("/worldmap");
    await whose(page, "Laura").click();
    await expect(page).toHaveURL("/worldmap?view=laura");
    await showRegion(page, "asia");
    await expect(page).toHaveURL("/worldmap?view=laura&region=asia");

    await page.getByRole("link", { name: "Home", exact: true }).first().click();
    await page.waitForURL("/");
    await page.goBack();

    await expect(page).toHaveURL("/worldmap?view=laura&region=asia");
    await expect(map(page)).toHaveAttribute("data-view", "laura");
    await expect(map(page)).toHaveAttribute("viewBox", regions.asia);
    await expect(page.getByRole("radio", { name: "Laura" })).toBeChecked();
  });

  test("an unknown view or region in the address shows everyone's world", async ({
    page,
  }) => {
    await page.goto("/worldmap?view=bob&region=mars");
    await expect(page.getByRole("radio", { name: "Combined" })).toBeChecked();
    await expect(map(page)).toHaveAttribute("data-view", "combined");
    // Nobody has been to Antarctica, so the world leaves it out
    await expect(map(page)).toHaveAttribute("viewBox", regions.world);
  });

  test("can zoom in and out of the map", async ({ page }) => {
    await page.goto("/worldmap");
    await showRegion(page, "europe");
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

  test("on a phone, sees the whole world first, and a continent bigger @phone", async ({
    page,
  }) => {
    await page.goto("/worldmap");
    const frame = page.getByRole("region", { name: /^Map/ });
    await expect(frame).toBeInViewport({ ratio: 1 });
    const fit = () =>
      frame.evaluate((element) => [
        element.scrollWidth === element.clientWidth,
        element.scrollHeight === element.clientHeight,
      ]);
    await expect.poll(fit).toEqual([true, true]);

    // Europe is drawn in a square frame, wider than the screen, and starts
    // on the countries we've been to rather than the Atlantic
    await showRegion(page, "europe");
    await expect
      .poll(() =>
        frame.evaluate((element) => [
          Math.round((element.clientHeight / element.clientWidth) * 10),
          element.scrollWidth > element.clientWidth * 1.5,
          element.scrollLeft > 0,
        ]),
      )
      .toEqual([10, true, true]);

    // Sideways it uses the whole width and shows the whole of Europe
    const size = page.viewportSize();
    if (!size) throw new Error("No viewport");
    await page.setViewportSize({ width: size.height, height: size.width });
    await expect
      .poll(() =>
        frame.evaluate((element) => [
          element.clientWidth / document.documentElement.clientWidth > 0.9,
          element.scrollWidth === element.clientWidth,
        ]),
      )
      .toEqual([true, true]);
  });

  test("can tap a country to see who has been, by the map", async ({
    page,
  }) => {
    await page.goto("/worldmap");
    const details = page.locator("#wm-details");
    const label = page.getByTestId("wm-picked");
    await expect(details).toHaveText("");
    await expect(label).toBeHidden();

    await map(page).locator('[data-code="BR"]').click();
    await expect(details).toHaveText("Brazil: Laura has been");
    await moveAway(page);
    await expect(label).toHaveText("BrazilLaura has been");
    await expect(label).toBeVisible();

    await map(page).locator('[data-code="AU"]').click();
    await moveAway(page);
    await expect(details).toHaveText("Australia: neither of us has been yet");
    await expect(label).toHaveText("AustraliaNeither of us has been yet");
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
    await showRegion(page, "europe");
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

  test("a tap just beside a small country's dot still picks it", async ({
    page,
  }) => {
    await page.goto("/worldmap");
    await showRegion(page, "europe");
    // Away from the frame's edges, so the tap lands on the map
    await page.getByRole("button", { name: "Zoom in" }).click();
    const sanMarino = map(page).locator('circle[data-code="SM"]');
    await sanMarino.scrollIntoViewIfNeeded();
    const dot = await sanMarino.boundingBox();
    if (!dot) throw new Error("No dot");
    // Beside the dot, on Italy
    await page.mouse.click(
      dot.x + dot.width / 2 + 9,
      dot.y + dot.height / 2 + 2,
    );
    await expect(page.locator("#wm-details")).toHaveText(
      "San Marino: Cam has been",
    );
    await moveAway(page);
    await expect(page.getByTestId("wm-picked")).toHaveText(
      "San MarinoCam has been",
    );

    // Escape puts the label away
    await page.getByRole("region", { name: /^Map/ }).focus();
    await page.keyboard.press("Escape");
    await expect(page.getByTestId("wm-picked")).toBeHidden();
  });
});
