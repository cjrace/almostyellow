import { test, expect } from "../playwright";
import fs from "fs";
import { whiskies } from "../firebase/fixtures";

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
    for (const whisky of whiskies) {
      expect(rows.some((row) => row.includes(whisky.id))).toBe(true);
      // Quoted, with quotes doubled
      expect(csv).toContain(`"${whisky.notes.replaceAll('"', '""')}"`);
    }
  });
});
