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

// The test of two quick ticks needs countries of its own too
const quickCountryFor: Record<string, string> = {
  "Mobile Chrome": "Estonia",
  "Google Chrome": "Latvia",
  "Mobile Safari": "Lithuania",
};

// And so does the test of Cam's driving
const drivingCountryFor: Record<string, string> = {
  "Mobile Chrome": "Austria",
  "Google Chrome": "Switzerland",
  "Mobile Safari": "Belgium",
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

// Opens a continent's section and waits for it to finish opening. Its rows
// count as visible and still while it grows, so a click straight away can
// land on a tick box nobody could see yet, and the page never scrolls to it.
// Mantine sets the height while it animates and removes it at the end.
async function openContinent(page: Page, continent: string) {
  await page.getByRole("button", { name: new RegExp(`^${continent}`) }).click();
  await expect(
    page.getByRole("region", { name: new RegExp(`^${continent}`) }),
  ).not.toHaveAttribute("style", /height/);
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

  await test.step("And it is still ticked after going to the map and back", async () => {
    await page.getByRole("link", { name: "View the map" }).click();
    await page.waitForURL("/worldmap");
    await page.goBack();
    await page.waitForURL("/admin/worldmap");
    await page.getByLabel("Find a country").fill(country);
    await expect(box).toBeChecked();
  });

  await test.step("Then the public map shows it", async () => {
    await page.goto("/worldmap?view=laura&show=list");
    await expect(page.getByRole("tabpanel", { name: "List" })).toContainText(
      country,
    );
    // Signed in, they can go straight back to change it
    await expect(
      page.getByRole("link", { name: "Update countries" }),
    ).toBeVisible();
  });

  await test.step("When they untick it, it is gone from the map", async () => {
    await page.goto("/admin/worldmap");
    await page.getByLabel("Find a country").fill(country);
    await box.uncheck();
    await expect(status).toHaveText(`Saved: Laura hasn't been to ${country}.`);

    await page.goto("/worldmap?view=laura&show=list");
    await expect(
      page.getByRole("heading", { name: "Laura's countries" }),
    ).toBeVisible();
    await expect(page.locator("#main-content")).not.toContainText(country);
  });
});

test("A signed-in admin can tick where Cam has driven, which ticks Cam too", async ({
  page,
}, testInfo) => {
  test.slow();
  const country = drivingCountryFor[testInfo.project.name] ?? "Denmark";
  const cam = page.getByRole("checkbox", {
    name: `Cam has been to ${country}`,
  });
  const drove = page.getByRole("checkbox", {
    name: `Cam has driven in ${country}`,
  });
  const status = page.getByRole("status").filter({ hasText: /Saved|save/ });

  await test.step("Given they have found a country Cam hasn't been to", async () => {
    await signInTo(page, "/admin/worldmap");
    await page.getByLabel("Find a country").fill(country);
    // A retry starts from whatever an earlier attempt left
    if (await cam.isChecked()) {
      await cam.uncheck();
      await expect(status).toContainText("hasn't been");
    }
    await expect(drove).not.toBeChecked();
  });

  await test.step("When they tick Cam drove, Cam is ticked as well", async () => {
    await drove.check();
    await expect(status).toHaveText(
      `Saved: Cam has driven in ${country}, so he has been there too.`,
    );
    await expect(cam).toBeChecked();
  });

  await test.step("Then the public map lists it where Cam has driven", async () => {
    await page.goto("/worldmap?view=drove&show=list");
    await expect(
      page.getByRole("heading", { name: "Where Cam has driven" }),
    ).toBeVisible();
    await expect(page.getByRole("tabpanel", { name: "List" })).toContainText(
      country,
    );
  });

  await test.step("When they untick Cam, his driving goes too", async () => {
    await page.goto("/admin/worldmap");
    await page.getByLabel("Find a country").fill(country);
    await cam.uncheck();
    await expect(status).toHaveText(
      `Saved: Cam hasn't been to ${country}, so hasn't driven there either.`,
    );
    await expect(drove).not.toBeChecked();
  });
});

test("A second tick stays ticked while the first one saves", async ({
  page,
}, testInfo) => {
  test.slow();
  const country = quickCountryFor[testInfo.project.name] ?? "Iceland";
  const cam = page.getByRole("checkbox", {
    name: `Cam has been to ${country}`,
  });
  const laura = page.getByRole("checkbox", {
    name: `Laura has been to ${country}`,
  });
  const status = page.getByRole("status").filter({ hasText: /Saved|save/ });

  await signInTo(page, "/admin/worldmap");
  await page.getByLabel("Find a country").fill(country);
  // A retry starts from whatever an earlier attempt left
  for (const box of [cam, laura]) {
    if (await box.isChecked()) {
      await box.uncheck();
      await expect(status).toContainText("hasn't been");
    }
  }

  // Hold back both saves until both boxes are ticked, then let through only
  // the first, to see the page before the second one finishes
  const releases: (() => void)[] = [];
  const held = [0, 1].map(
    () => new Promise<void>((resolve) => releases.push(resolve)),
  );
  let saves = 0;
  await page.route("**/admin/worldmap", async (route) => {
    if (route.request().method() === "POST") await held[saves++];
    await route.continue();
  });

  await cam.check();
  await laura.check();
  releases[0]();
  await expect(status).toHaveText(`Saved: Cam has been to ${country}.`);
  await expect(laura).toBeChecked();

  releases[1]();
  await expect(status).toHaveText(`Saved: Laura has been to ${country}.`);
  await expect(cam).toBeChecked();
  await expect(laura).toBeChecked();
});

test.describe("A signed-in admin browsing the countries by continent", () => {
  test.beforeEach(async ({ page }) => {
    await signInTo(page, "/admin/worldmap");
  });

  test("sees how many countries each of us has been to in a continent", async ({
    page,
  }) => {
    // Cam has been to Peru in the fixtures, and Laura to Brazil
    await expect(
      page.getByRole("button", { name: /^South America/ }),
    ).toContainText(/Cam 1 of \d+ · Laura 1 of \d+/);
  });

  test("can list only the countries we've been to", async ({ page }) => {
    await page.getByText("Been to", { exact: true }).click();
    await openContinent(page, "South America");
    const southAmerica = page.getByRole("table", {
      name: "Countries in South America",
    });
    await expect(
      southAmerica.getByRole("rowheader", { name: "Peru" }),
    ).toBeVisible();
    await expect(
      southAmerica.getByRole("rowheader", { name: "Chile" }),
    ).toHaveCount(0);
    await expect(
      page.getByRole("checkbox", { name: "Cam has been to Peru" }),
    ).toBeChecked();
    await expect(
      page.getByRole("checkbox", { name: "Laura has been to Peru" }),
    ).not.toBeChecked();
  });

  test("can list only the countries neither of us has been to", async ({
    page,
  }) => {
    await page.getByText("Not been yet", { exact: true }).click();
    await openContinent(page, "Europe");
    const europe = page.getByRole("table", { name: "Countries in Europe" });
    await expect(
      europe.getByRole("rowheader", { name: "Germany" }),
    ).toBeVisible();
    await expect(europe.getByRole("rowheader", { name: "France" })).toHaveCount(
      0,
    );
  });

  test("is told when the filter hides what they searched for", async ({
    page,
  }) => {
    // Both of us have been to France in the fixtures
    await page.getByText("Not been yet", { exact: true }).click();
    const search = page.getByLabel("Find a country");
    await search.fill("france");
    const status = page.getByRole("status");
    await expect(
      status.filter({ hasText: 'No countries matching "france"' }),
    ).toHaveText(
      'No countries matching "france" are in "Not been yet". Choose All to see every match.',
    );

    await search.fill("narnia");
    await expect(status.filter({ hasText: "narnia" })).toHaveText(
      'No countries match "narnia".',
    );
  });

  test("is told beside the country when a change can't be saved", async ({
    page,
  }) => {
    // Refuse the save, so nothing is changed for the other tests
    await page.route("**/admin/worldmap", async (route) => {
      if (route.request().method() === "POST") await route.abort();
      else await route.continue();
    });
    await openContinent(page, "Europe");
    const box = page.getByRole("checkbox", { name: "Cam has been to Germany" });
    await box.click();

    const row = page.getByRole("row").filter({ has: box });
    await expect(row).toContainText("Couldn't save for Cam. Please try again.");
    await expect(row).toBeInViewport();
    await expect(box).not.toBeChecked();
    await expect(box).toHaveAccessibleDescription(/Couldn't save for Cam/);
  });

  test("has tick boxes at least 24 pixels across", async ({ page }) => {
    await page.getByLabel("Find a country").fill("france");
    const box = page.getByRole("checkbox", { name: "Cam has been to France" });
    const bounds = await box.boundingBox();
    expect(bounds?.width).toBeGreaterThanOrEqual(24);
    expect(bounds?.height).toBeGreaterThanOrEqual(24);
  });
});
