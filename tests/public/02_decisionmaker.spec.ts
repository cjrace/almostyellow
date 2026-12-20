import { test, expect } from "../playwright";

test.describe("A visitor on the decision maker", () => {
  test("is asked for at least two options first", async ({ page }) => {
    await page.goto("/decisionmaker");

    // No decision before asking for one
    await expect(page.getByTestId("choice_made")).toHaveCount(0);

    // Prematurely press the button
    await page.getByRole("button", { name: "Make a decision" }).click();

    // Expect an error and no decision
    await expect(page.getByRole("paragraph")).toContainText(
      "Please enter at least 2 options.",
    );
    await expect(page.getByTestId("choice_made")).toHaveCount(0);

    // Enter one thing in the box
    await page.getByLabel("List out your options").fill("Only one road ahead");
    await page.getByRole("button", { name: "Make a decision" }).click();

    // Expect an error and no decision
    await expect(page.getByRole("paragraph")).toContainText(
      "Please enter at least 2 options.",
    );
    await expect(page.getByTestId("choice_made")).toHaveCount(0);
  });

  test("gets one of their options as the decision", async ({ page }) => {
    await page.goto("/decisionmaker");

    // Some example initial options
    const takeawayOptions = [
      "Nandos",
      "Shake N Cake",
      "McDonalds",
      "Dominos",
      "KFC",
      "Bella Italia",
    ];

    // Paste together with new line breaks to reuse as the input
    const optionsToEnter = takeawayOptions.join("\n");

    // Add some options and make a decision
    await page.getByLabel("List out your options").fill(optionsToEnter);
    await page.getByRole("button", { name: "Make a decision" }).click();

    // Get the chosen takeaway text
    const chosenTakeaway = await page.getByTestId("choice_made").textContent();

    // Assert that the chosen takeaway is one of the provided options
    expect(takeawayOptions).toContain(chosenTakeaway);
  });
});
