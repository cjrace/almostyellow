import { test, expect } from "../playwright";
import { ENCODED_BASE_URL } from "../ports.mts";

test.describe("A visitor on the homepage", () => {
  test("can open the cocktails page and come back", async ({ page }) => {
    await page.goto("/");

    await Promise.all([
      page.waitForURL("/cocktails"),
      page.getByRole("link", { name: "Cocktail time!" }).click(),
    ]);
    await expect(page).toHaveTitle("Cocktails | Almost Yellow");
    await expect(page.locator("h1")).toContainText("Cocktails");

    await Promise.all([
      page.waitForURL("/"),
      page.getByRole("link", { name: "Home" }).click(),
    ]);
    await expect(page).toHaveTitle("Almost Yellow");
  });

  test("can find all nine games, open Irish Bingo and come back", async ({
    page,
  }) => {
    await page.goto("/");

    await Promise.all([
      page.waitForURL("/games"),
      page.getByRole("link", { name: "View our games" }).click(),
    ]);
    await expect(page).toHaveTitle("Games | Almost Yellow");
    await expect(page.locator("h1")).toContainText("Our games");

    const games = {
      "Boom Boom Pirate": "boomboompirate",
      "Cow race": "cowrace",
      "Irish Bingo": "irishbingo",
      "Quiz buzzer": "buzzer",
      "Red or Black v1": "redorblack",
      "Snakes and Ladders": "snakesandladders",
      Suits: "suits",
      Uno: "uno",
      "Uno tracker": "uno-tracker",
    };
    const cards = page.getByRole("main").getByRole("article");
    await expect(cards).toHaveCount(Object.keys(games).length);
    for (const [name, slug] of Object.entries(games)) {
      await expect(
        cards.getByRole("link", { name, exact: true }),
      ).toHaveAttribute("href", "/games/" + slug);
    }

    await Promise.all([
      page.waitForURL("/games/irishbingo"),
      page.getByRole("link", { name: "Irish Bingo" }).click(),
    ]);
    await expect(page).toHaveTitle("Irish Bingo | Almost Yellow");
    await expect(page.locator("h1")).toContainText("Irish Bingo");

    await Promise.all([
      page.waitForURL("/games"),
      page.getByLabel("Back to our games list").click(),
    ]);
    await Promise.all([
      page.waitForURL("/"),
      page.getByRole("link", { name: "Home" }).click(),
    ]);
    await expect(page).toHaveTitle("Almost Yellow");
  });

  test("can open the decision maker and come back", async ({ page }) => {
    await page.goto("/");

    await Promise.all([
      page.waitForURL("/decisionmaker"),
      page.getByRole("link", { name: "How we make decisions" }).click(),
    ]);
    await expect(page).toHaveTitle("Decision Maker | Almost Yellow");
    await expect(page.locator("h1")).toContainText("The Decision Maker");

    await Promise.all([
      page.waitForURL("/"),
      page.getByRole("link", { name: "Home" }).click(),
    ]);
    await expect(page).toHaveTitle("Almost Yellow");
  });

  test("can open the login page and come back", async ({ page }) => {
    await page.goto("/");

    await Promise.all([
      page.waitForURL(`/admin/login?callbackUrl=${ENCODED_BASE_URL}%2Fadmin`),
      page.getByRole("link", { name: "Admin stuff" }).click(),
    ]);
    await expect(page).toHaveTitle("Login | Almost Yellow");
    await expect(page.locator("h1")).toContainText(
      "Want to access the good stuff?",
    );

    await Promise.all([
      page.waitForURL("/"),
      page.getByRole("link", { name: "Back to our homepage" }).click(),
    ]);
    await expect(page).toHaveTitle("Almost Yellow");
  });
});
