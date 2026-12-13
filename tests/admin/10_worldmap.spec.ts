import { test, expect, type Page } from "../playwright";
import { getCredentials } from "./helpers";
import { BASE_URL } from "../ports.mts";

// Every browser runs this at the same time against the one set of countries,
// so each changes a country of its own that no fixture or other test uses.
// The public map tests don't count countries, so these changes can't upset
// them.
const countryFor: Record<string, string> = {
  "Mobile Chrome": "Norway",
  "Google Chrome": "Sweden",
  "Mobile Safari": "Finland",
};

async function signInTo(page: Page, path: string) {
  const { email, password } = getCredentials();
  await page.goto(`/admin/login?callbackUrl=${BASE_URL}${path}`);
  await page.getByPlaceholder("e.g. simply@thebest.co.uk").fill(email);
  await page.getByPlaceholder("Enter password").fill(password);
  await Promise.all([
    page.waitForURL(path, { timeout: 15_000 }),
    page.getByRole("button", { name: "Log in" }).click(),
  ]);
}

test("A signed-in admin can add and remove a country on the world map", async ({
  page,
}, testInfo) => {
  test.slow();
  const country = countryFor[testInfo.project.name] ?? "Iceland";
  const box = page.getByRole("checkbox", {
    name: `Laura has been to ${country}`,
  });
  const status = page.getByRole("status").filter({ hasText: /Saved|save/ });

  await test.step("Given they are on the admin world map page", async () => {
    await signInTo(page, "/admin/worldmap");
    await expect(page).toHaveTitle("Update the world map | Almost Yellow");
    await expect(page.locator("h1")).toHaveText("Countries we've been to");
  });

  await test.step("When they find a country and tick it for Laura, it is saved", async () => {
    await page.getByLabel("Find a country").fill(country.slice(0, 4));
    await expect(page.getByRole("rowheader", { name: country })).toBeVisible();
    // A retry starts from whatever an earlier attempt left
    if (await box.isChecked()) {
      await box.uncheck();
      await expect(status).toHaveText(
        `Saved: Laura hasn't been to ${country}.`,
      );
    }
    // By keyboard, as Safari doesn't focus a checkbox that is tapped
    await box.focus();
    await page.keyboard.press("Space");
    await expect(status).toHaveText(`Saved: Laura has been to ${country}.`);
    await expect(box).toBeChecked();
    await expect(box).toBeFocused();
  });

  await test.step("Then the public map shows it", async () => {
    await page.goto("/worldmap?view=laura");
    await expect(
      page
        .locator("div")
        .filter({
          has: page.getByRole("heading", { name: /^Laura has been to/ }),
        })
        .last(),
    ).toContainText(country);
  });

  await test.step("When they untick it, it is gone from the map", async () => {
    await page.goto("/admin/worldmap");
    await page.getByLabel("Find a country").fill(country);
    await box.uncheck();
    await expect(status).toHaveText(`Saved: Laura hasn't been to ${country}.`);

    await page.goto("/worldmap?view=laura");
    await expect(
      page.getByRole("heading", { name: /^Laura has been to/ }),
    ).toBeVisible();
    await expect(page.locator("#main-content")).not.toContainText(country);
  });
});

test("Only countries we've been to can be shown", async ({ page }) => {
  await signInTo(page, "/admin/worldmap");
  await page.getByLabel("Only countries we've been to").check();
  await expect(page.getByRole("rowheader", { name: "Peru" })).toBeVisible();
  await expect(page.getByRole("rowheader", { name: "Germany" })).toBeHidden();
  await expect(
    page.getByRole("checkbox", { name: "Cam has been to Peru" }),
  ).toBeChecked();
  await expect(
    page.getByRole("checkbox", { name: "Laura has been to Peru" }),
  ).not.toBeChecked();
});
