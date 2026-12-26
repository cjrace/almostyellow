import {
  test,
  expect,
  goatcounterEvents as events,
  goatcounterHits as hits,
  type Page,
} from "../playwright";

// The GoatCounter script is stubbed in tests/playwright.ts, which records page
// paths and event names apart. Filtering, sorting and searching each send one
// fixed name for each page view, never which filter, the value chosen or what
// was typed. Clearing sends nothing, and every download counts.

async function download(page: Page) {
  const started = page.waitForEvent("download");
  await page.getByRole("button", { name: "Download CSV" }).click();
  await started;
}

// Chooses the first option of a Select, whatever the journal currently holds
async function chooseFirst(page: Page, label: string) {
  await page.getByRole("combobox", { name: label, exact: true }).click();
  await page.getByRole("option").first().click();
}

test.describe("A visitor to the whisky journal", () => {
  test("sends that they filtered, sorted and searched once for each page view, and each download", async ({
    page,
  }) => {
    await page.goto("/whiskyjournal");
    await expect.poll(() => hits(page)).toEqual(["/whiskyjournal"]);
    expect(await events(page)).toEqual([]);
    await page.getByRole("button", { name: "Sort and filter" }).click();

    await test.step("When they choose every filter, one event is sent", async () => {
      // The options narrow as filters stack up, so the price band, which can
      // leave nothing to show, goes last
      await chooseFirst(page, "Whisky type");
      await chooseFirst(page, "Distillery");
      await chooseFirst(page, "Rating");
      await chooseFirst(page, "Region");
      await chooseFirst(page, "Price");
      await expect.poll(() => events(page)).toEqual(["filter:whisky"]);
    });

    await test.step("When they clear them all, choose one again, sort, search and download, each kind is sent", async () => {
      // Pressed by keyboard: scrolling down to the button brings in "Back to
      // top", which can slide over it part way through a click
      await page
        .getByRole("button", { name: "Clear All Filters" })
        .press("Enter");
      await chooseFirst(page, "Distillery");
      await chooseFirst(page, "Sort by");
      await page
        .getByPlaceholder("Search whisky names or distilleries...")
        .fill("Private-search");
      await expect(page.locator("#main-content")).not.toContainText(
        /Talisker 10 Year Old/,
      );
      // Clearing the search and typing another is still one use
      await page
        .getByPlaceholder("Search whisky names or distilleries...")
        .fill("");
      await page
        .getByPlaceholder("Search whisky names or distilleries...")
        .fill("Private");
      const used = ["filter:whisky", "sort:whisky", "search:whisky"];
      expect(await events(page)).toEqual(used);
      await download(page);
      await download(page);
      await expect
        .poll(() => events(page))
        .toEqual([...used, "download:whisky", "download:whisky"]);
    });

    await test.step("When they leave and come back, it is a new page view, so a filter counts again", async () => {
      await page.getByRole("link", { name: "Back to our homepage" }).click();
      await expect.poll(() => hits(page)).toEqual(["/whiskyjournal", "/"]);
      await page.getByRole("link", { name: "Cam's whisky journal" }).click();
      await expect
        .poll(() => hits(page))
        .toEqual(["/whiskyjournal", "/", "/whiskyjournal"]);
      await page.getByRole("button", { name: "Sort and filter" }).click();
      await chooseFirst(page, "Distillery");
      await expect.poll(() => events(page)).toHaveLength(6);
      expect((await events(page)).at(-1)).toBe("filter:whisky");
    });
  });
});

test.describe("A visitor to the film list", () => {
  test("sends that they filtered, sorted, searched and downloaded, and nothing more", async ({
    page,
  }) => {
    await page.goto("/films");
    await expect.poll(() => hits(page)).toEqual(["/films"]);
    expect(await events(page)).toEqual([]);
    await page.getByRole("button", { name: "Sort and filter" }).click();

    await chooseFirst(page, "IMDB top 30");
    await chooseFirst(page, "Watched");
    await chooseFirst(page, "In jar");
    await expect.poll(() => events(page)).toEqual(["filter:films"]);

    // Choosing the other answer and clearing send nothing
    await page.getByRole("combobox", { name: "Watched", exact: true }).click();
    await page.getByRole("option").last().click();
    await page.getByRole("button", { name: "Clear all filters" }).click();
    expect(await events(page)).toEqual(["filter:films"]);
    // The first option is the order already in use, so pick the last
    await page.getByRole("combobox", { name: "Sort by", exact: true }).click();
    await page.getByRole("option").last().click();
    await page.getByPlaceholder("Search film titles...").fill("Private-search");
    await expect(page.locator("#main-content")).not.toContainText(
      /Seven Samurai/,
    );
    await download(page);
    await expect
      .poll(() => events(page))
      .toEqual([
        "filter:films",
        "sort:films",
        "search:films",
        "download:films",
      ]);
  });
});

test.describe("A visitor to the cocktails", () => {
  test("sends that they filtered and searched once, never which spirit or the search", async ({
    page,
  }) => {
    await page.goto("/cocktails");
    await expect.poll(() => hits(page)).toEqual(["/cocktails"]);
    expect(await events(page)).toEqual([]);

    const manhattan = page.getByRole("heading", { name: "Manhattan" });
    const spirit = page.getByLabel("Filter by base spirit");

    // Choosing "All spirits" is not using the filter
    await spirit.selectOption("All spirits");
    expect(await events(page)).toEqual([]);

    // The page can still be hydrating, so try again until the change takes
    // effect. However many tries it takes, the event is sent once
    await expect(async () => {
      await spirit.selectOption("All spirits");
      await spirit.selectOption("Gin");
      await expect(manhattan).toBeHidden({ timeout: 1_000 });
    }).toPass();
    await expect.poll(() => events(page)).toEqual(["filter:cocktails"]);

    await spirit.selectOption("All spirits");
    await expect(manhattan).toBeVisible();
    await spirit.selectOption("Rum");
    await expect(manhattan).toBeHidden();
    await page
      .getByPlaceholder("Search cocktail names...")
      .fill("Private-search");
    await expect(page.getByText(/Showing 0 of/)).toBeVisible();
    await expect
      .poll(() => events(page))
      .toEqual(["filter:cocktails", "search:cocktails"]);
  });
});
