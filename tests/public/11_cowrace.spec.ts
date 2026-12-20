import { test, expect, type Page } from "../playwright";
import { expectGameFits } from "../gameplay";
import { confettiBadge, mockConfetti } from "../confetti";

// The running order, finish times and stepped movement are worked out in
// src/cowrace/race.ts and covered by tests/unit/cowrace.test.ts. These check
// that the page plays a race back, and that it fits on a phone.

// Sets up a short race, then freezes time so the test decides how far it runs
async function startRace(page: Page, cows: number) {
  await page.goto("/games/cowrace");
  const slider = page.getByRole("slider", { name: "Number of cows" });
  await slider.press("Home");
  for (let i = 2; i < cows; i++) await slider.press("ArrowRight");
  await expect(slider).toHaveAttribute("aria-valuenow", String(cows));
  await page.getByText("Short", { exact: false }).first().click();
  await page.clock.install({ time: new Date("2026-11-07T12:00:00Z") });
  await page.clock.pauseAt(new Date("2026-11-07T12:01:00Z"));
  await page.getByRole("button", { name: "Start race" }).click();
  await expect(page.getByRole("button", { name: "Cancel race" })).toBeFocused();
}

// Moves the race on in the biggest steps it takes, a quarter of a second, as
// drawing every frame in between is slow in WebKit
async function runRace(page: Page, seconds: number) {
  for (let step = 0; step < seconds * 4; step++)
    await page.clock.fastForward(250);
}

// Mantine's dialog animates on timers, so let the frozen clock tick on until
// the dialog has finished appearing or gone
async function tickUntilDialog(page: Page, shown: boolean) {
  const dialog = page.getByRole("dialog", { name: "Race results" });
  await expect
    .poll(async () => {
      await page.clock.runFor(100);
      if (!(await dialog.isVisible())) return "gone";
      return dialog.evaluate((element) => getComputedStyle(element).opacity);
    })
    .toBe(shown ? "1" : "gone");
  return dialog;
}

// The right edge of a cow against the left edge of the finish line
async function gapToFinish(page: Page, cow: number) {
  return page.evaluate((number) => {
    const lane = document
      .querySelector(`[data-testid="cow-${String(number)}"]`)
      ?.closest("div[class*='lane']");
    const cowBox = lane
      ?.querySelector("[data-testid^='cow-']")
      ?.getBoundingClientRect();
    const finish = lane
      ?.querySelector("[data-testid='finish']")
      ?.getBoundingClientRect();
    if (!cowBox || !finish) throw new Error("The lane is missing");
    return finish.left - cowBox.right;
  }, cow);
}

test.describe("A spectator at the cow race", () => {
  test("can watch a race, see the full finishing order and race again", async ({
    page,
  }) => {
    const cows = [1, 2, 3, 4];
    await mockConfetti(page);
    await startRace(page, cows.length);

    await test.step("When the cows are halfway, one is in the lead", async () => {
      // Past half of the longest short race, and before the quickest cow is home
      await runRace(page, 3.5);
      await expect(page.getByRole("status")).toContainText("is in the lead");
      await expect(page.getByTestId("winner")).toBeHidden();
      for (const cow of cows)
        expect(await gapToFinish(page, cow)).toBeGreaterThanOrEqual(-1);
    });

    await test.step("Then every cow finishes on the line, with its place and a winner", async () => {
      await runRace(page, 4);
      await expect(page.getByTestId("winner")).toContainText(/Cow \d wins!/);
      await expect(page.getByRole("status")).toContainText("wins the race");
      await expect(confettiBadge(page)).toBeVisible();
      const places: (string | null)[] = [];
      for (const cow of cows) {
        expect(Math.abs(await gapToFinish(page, cow))).toBeLessThanOrEqual(1);
        places.push(
          await page.getByTestId(`place-${String(cow)}`).textContent(),
        );
      }
      expect(places.sort()).toEqual(["1st", "2nd", "3rd", "4th"]);
    });

    await test.step("And the results list every cow once", async () => {
      const results = await tickUntilDialog(page, true);
      const names = await results
        .getByRole("list", { name: "Finishing order" })
        .getByRole("listitem")
        .allTextContents();
      expect(new Set(names).size).toBe(cows.length);
      await expect(results).toContainText(
        (await page.getByTestId("winner").textContent()) ?? "",
      );
    });

    await test.step("When they close the results with the keyboard, they can race again", async () => {
      await page.keyboard.press("Escape");
      await tickUntilDialog(page, false);
      const again = page.getByRole("button", { name: "Race again" });
      await expect(again).toBeFocused();
      await again.click();
      await expect(
        page.getByRole("button", { name: "Cancel race" }),
      ).toBeFocused();
      await expect(page.getByTestId("winner")).toBeHidden();
    });

    await test.step("And cancelling that race returns to the same settings, with no late result", async () => {
      await runRace(page, 2);
      await page.getByRole("button", { name: "Cancel race" }).click();
      await expect(
        page.getByRole("button", { name: "Start race" }),
      ).toBeFocused();
      await expect(
        page.getByRole("slider", { name: "Number of cows" }),
      ).toHaveAttribute("aria-valuenow", String(cows.length));
      await runRace(page, 7);
      await expect(page.getByTestId("winner")).toHaveCount(0);
      await expect(page.getByRole("dialog")).toHaveCount(0);
      await expect(page.getByRole("status")).toHaveText("Race cancelled");
    });
  });

  test(
    "who requests reduced motion sees the cows jump in steps and no confetti",
    { tag: "@desktop" },
    async ({ page }) => {
      await page.emulateMedia({ reducedMotion: "reduce" });
      const requests: string[] = [];
      await page.route("https://run.confettipage.com/**", (route) => {
        requests.push(route.request().url());
        return route.abort();
      });
      await startRace(page, 3);

      await runRace(page, 2);
      const position = await page
        .getByTestId("cow-1")
        .evaluate((element) => element.style.getPropertyValue("--p"));
      expect(Number(position) * 8).toBe(Math.round(Number(position) * 8));

      await runRace(page, 5);
      await expect(page.getByTestId("winner")).toBeVisible();
      expect(requests).toEqual([]);
    },
  );
});

// The race fills the screen and never scrolls on a phone, either way up. The
// controls sit above the track when upright and beside it when sideways, where
// a small phone has the least room.
for (const [view, viewport] of [
  ["upright", undefined],
  ["sideways", { width: 667, height: 320 }],
] as const) {
  test.describe(
    `A spectator on a phone held ${view}`,
    { tag: "@phone" },
    () => {
      if (viewport) test.use({ viewport });

      test("sees the whole race without scrolling, even with ten cows", async ({
        page,
      }) => {
        await mockConfetti(page);
        await page.goto("/games/cowrace");
        await page.getByRole("slider", { name: "Number of cows" }).press("End");
        await expectGameFits(page);

        await startRace(page, 10);
        await expect(page.getByTestId("finish")).toHaveCount(10);
        await expectGameFits(page);

        await runRace(page, 7);
        await expect(page.getByTestId("winner")).toBeVisible();
        const dialog = await tickUntilDialog(page, true);
        await expect(dialog).toBeInViewport({ ratio: 1 });

        await page.keyboard.press("Escape");
        await tickUntilDialog(page, false);
        await expectGameFits(page);
      });
    },
  );
}
