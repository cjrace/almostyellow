import { test, expect } from "../playwright";
import fs from "fs";
import { whiskies } from "../firebase/fixtures";
import { whiskyTypes } from "../../src/whiskyjournal/whiskytypes";

test.describe("A visitor to the whisky journal", () => {
  for (const [locale, timezoneId] of [
    ["en-US", "America/Los_Angeles"],
    ["ja-JP", "Pacific/Kiritimati"],
  ]) {
    test.describe(`${locale} in ${timezoneId}`, () => {
      test.use({ locale, timezoneId });

      test("sees the same UK dates before and after hydration", async ({
        page,
      }) => {
        const errors: string[] = [];
        page.on("pageerror", (error) => errors.push(error.message));
        const response = await page.goto("/whiskyjournal");
        expect(await response?.text()).toContain("24/11/2024");
        await expect(
          page.getByText("Last edited: 24/11/2024", { exact: true }),
        ).toHaveCount(whiskies.length);
        expect(errors).toEqual([]);
      });
    });
  }

  test("sees the journal and can filter it by distillery", async ({ page }) => {
    await page.goto("/");
    await page.getByRole("link", { name: "Cam's whisky journal" }).click();

    await expect(page).toHaveTitle("Whisky Journal | Almost Yellow");

    // Check the seeded whisky entries are loaded
    await expect(page.locator("#main-content")).toContainText(
      /Talisker 10 Year Old/,
      { timeout: 10000 },
    );
    await expect(page.locator("#main-content")).toContainText(/Black Label/);

    // Check only Talisker is there after playing with filters
    await page.getByRole("button", { name: "Sort and filter" }).click();
    await page.getByPlaceholder("Select distillery").click();
    await page.getByRole("option", { name: "Talisker" }).click();

    await expect(page.locator("#main-content")).toContainText(
      /Talisker 10 Year Old/,
    );
    await expect(page.locator("#main-content")).not.toContainText(
      /Black Label/,
    );

    // Check both are there after clearing filters
    await page.getByRole("button", { name: "Clear All Filters" }).click();
    await expect(page.locator("#main-content")).toContainText(
      /Talisker 10 Year Old/,
    );
    await expect(page.locator("#main-content")).toContainText(/Black Label/);
  });

  test("can search whiskies by name", async ({ page }) => {
    await page.goto("/");
    await page.getByRole("link", { name: "Cam's whisky journal" }).click();
    await page.fill('input[placeholder="Search whisky names..."]', "Talisker");

    await expect(page.locator("#main-content")).toContainText(
      /Talisker 10 Year Old/,
    );
    await expect(page.locator("#main-content")).not.toContainText(
      /Black Label/,
    );

    // Clear search and check both whiskies are there
    await page.click('button[aria-label="Clear search query"]');
    await expect(page.locator("#main-content")).toContainText(
      /Talisker 10 Year Old/,
    );
    await expect(page.locator("#main-content")).toContainText(/Black Label/);
  });

  test("can filter by the whisky types in the journal", async ({ page }) => {
    await page.goto("/whiskyjournal");
    await page.getByRole("button", { name: "Sort and filter" }).click();
    await page.getByPlaceholder("Select whisky type").click();
    // Admin tests add whiskies as this runs, but none is a blended grain
    await expect(
      page.getByRole("option", { name: "Blended grain" }),
    ).toHaveCount(0);
    await page.getByRole("option", { name: "Single pot still" }).click();

    await expect(page.locator("#main-content")).toContainText(
      /Redbreast 12 Year Old/,
    );
    await expect(page.locator("#main-content")).not.toContainText(
      /Talisker 10 Year Old/,
    );
  });

  test("can read what every whisky type means", async ({ page }) => {
    await page.goto("/whiskyjournal");
    const guide = page.getByRole("button", {
      name: "What do the whisky types mean?",
    });
    const terms = page.getByRole("term");
    await expect(guide).toHaveAttribute("aria-expanded", "false");
    await expect(terms.first()).toBeHidden();

    // A search with no results doesn't take the guide away or shorten it
    await page
      .getByPlaceholder("Search whisky names...")
      .fill("Nothing is called this");
    await expect(page.getByRole("status")).toContainText("Showing 0 of");
    await guide.click();
    await expect(terms).toHaveText(whiskyTypes.map((type) => type.label));
    await expect(page.getByRole("definition")).toHaveText(
      whiskyTypes.map((type) => type.description),
    );
    await expect(terms.last()).toBeVisible();
    await expect(
      page.getByText("Some of these categories overlap"),
    ).toBeVisible();

    await guide.click();
    await expect(terms.first()).toBeHidden();
  });

  test("can tap a whisky's type to see what it means", async ({ page }) => {
    await page.goto("/whiskyjournal");
    const badge = (name: string) =>
      page
        .locator(".mantine-Paper-root")
        .filter({ has: page.getByRole("heading", { name, exact: true }) })
        .getByRole("button", { name: /whisky type definition$/ });
    const talisker = badge("Talisker 10 Year Old");
    const popover = page.getByRole("dialog");
    const results = await page.getByRole("status").textContent();

    await talisker.click();
    await expect(popover).toHaveText(
      `Single malt${whiskyTypes[0].description}`,
    );
    // Escape works once focus has moved into the popover
    await expect(popover).toBeFocused();
    await page.keyboard.press("Escape");
    await expect(popover).toBeHidden();

    // By keyboard, closing puts focus back on the badge. Safari doesn't focus
    // a clicked button, so this can't be checked after a click.
    for (const key of ["Enter", "Space"]) {
      await talisker.press(key);
      await expect(popover).toBeFocused();
      await page.keyboard.press("Escape");
      await expect(popover).toBeHidden();
      await expect(talisker).toBeFocused();
    }

    await talisker.click();
    await expect(popover).toBeVisible();
    await talisker.click();
    await expect(popover).toBeHidden();

    await badge("Johnnie Walker Black Label").click();
    await expect(popover).toContainText("different whisky styles");
    await page.getByRole("heading", { level: 1 }).click();
    await expect(popover).toBeHidden();

    // Looking at a definition doesn't filter the journal
    await expect(page.getByRole("status")).toHaveText(String(results));
  });

  test("can download the journal as a CSV", async ({ page }) => {
    await page.goto("/whiskyjournal");
    const [download] = await Promise.all([
      page.waitForEvent("download"),
      page.getByRole("button", { name: "Download CSV" }).click(),
    ]);

    const path: string | null = await download.path();
    if (!path) throw new Error("Download path not found");
    const csv: string = fs.readFileSync(path, "utf-8");
    const rows: string[] = csv.split("\n");

    // The header, then the whiskies in tests/firebase/fixtures.ts. Admin tests
    // running at the same time can add their own, so check for these rather
    // than an exact count.
    expect(rows[0]).toContain("Last Edited");
    expect(rows[0]).toContain("Age,Whisky type,ABV");
    expect(csv).toContain('"Single pot still"');
    for (const whisky of whiskies) {
      expect(rows.some((row) => row.includes(whisky.id))).toBe(true);
    }
  });
});
