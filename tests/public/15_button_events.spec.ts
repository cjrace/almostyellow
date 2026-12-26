import {
  test,
  expect,
  goatcounterEvents as events,
  goatcounterHits as hits,
} from "../playwright";
import { clickConfetti, confettiBadge, mockConfetti } from "../confetti";

// The GoatCounter script is stubbed in tests/playwright.ts, which records page
// paths and event names apart.
test.describe("A visitor pressing a button that counts", () => {
  test("sends one event for each decision, never the options", async ({
    page,
  }) => {
    await mockConfetti(page);
    await page.goto("/decisionmaker");
    await expect.poll(() => hits(page)).toEqual(["/decisionmaker"]);
    const decide = page.getByRole("button", { name: "Make a decision" });

    await test.step("When they enter too few options, nothing is sent", async () => {
      await decide.click();
      await expect(
        page.getByText("Please enter at least 2 options."),
      ).toBeVisible();
      expect(await events(page)).toEqual([]);
    });

    await test.step("When a decision is made, only its fixed name is sent, not the confetti it sets off", async () => {
      await page
        .getByLabel("List out your options")
        .fill("Private-option-one\nPrivate-option-two");
      await decide.click();
      await expect(page.getByTestId("choice_made")).toBeVisible();
      await expect(confettiBadge(page)).toBeVisible();
      expect(await events(page)).toEqual(["decision:made"]);
    });

    await test.step("When they ask again, it counts again", async () => {
      await decide.click();
      await expect
        .poll(() => events(page))
        .toEqual(["decision:made", "decision:made"]);
    });
  });

  test("sends one event each time they press the confetti button", async ({
    page,
  }) => {
    await mockConfetti(page);
    await page.goto("/games");
    await expect.poll(() => hits(page)).toEqual(["/games"]);
    await clickConfetti(page);
    await expect.poll(() => events(page)).toEqual(["confetti:throw"]);
    await clickConfetti(page);
    await expect
      .poll(() => events(page))
      .toEqual(["confetti:throw", "confetti:throw"]);
    expect(await hits(page)).toEqual(["/games"]);
  });
});
