import { test, expect } from "../playwright";

test('The homepage shows the "Almost Yellow" title', async ({ page }) => {
  await page.goto("/");
  // Check the h1 exists
  await expect(page.locator("h1")).toContainText("Almost Yellow");
  // Check the overall website title exists
  await expect(page).toHaveTitle("Almost Yellow");
});

test.describe("A visitor on the homepage", () => {
  test("sees unclipped tiles that fill the grid without gaps in its device viewport", async ({
    page,
  }) => {
    await page.goto("/");
    const tiles = page.locator("main a");
    await expect(tiles).toHaveCount(7);

    for (const tile of await tiles.all()) {
      const fits = await tile.evaluate((element) => {
        const box = element.getBoundingClientRect();
        return [...element.querySelectorAll("span")].every((span) => {
          const text = span.getBoundingClientRect();
          return (
            text.left >= box.left - 1 &&
            text.right <= box.right + 1 &&
            text.top >= box.top - 1 &&
            text.bottom <= box.bottom + 1
          );
        });
      });
      expect(fits).toBe(true);
    }

    // The middle of every grid cell is covered by a tile, so nothing is left
    // empty (this is by position, as a phone's page is taller than its window)
    const empty = await page.evaluate(() => {
      const grid = document.querySelector("main > div");
      if (!grid) throw new Error("The tile grid is missing.");
      const box = grid.getBoundingClientRect();
      const style = getComputedStyle(grid);
      const tracks = (value: string) =>
        value.split(" ").map((size) => Number.parseFloat(size));
      const gap = Number.parseFloat(style.columnGap);
      const rects = [...grid.querySelectorAll("a")].map((tile) =>
        tile.getBoundingClientRect(),
      );
      let empties = 0;
      let top = box.top;
      for (const height of tracks(style.gridTemplateRows)) {
        let left = box.left;
        for (const width of tracks(style.gridTemplateColumns)) {
          const x = left + width / 2;
          const y = top + height / 2;
          const covered = rects.some(
            (rect) =>
              x >= rect.left &&
              x <= rect.right &&
              y >= rect.top &&
              y <= rect.bottom,
          );
          if (!covered) empties++;
          left += width + gap;
        }
        top += height + gap;
      }
      return empties;
    });
    expect(empty).toBe(0);

    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBe(true);
  });
});
