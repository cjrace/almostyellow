import { randomUUID } from "node:crypto";
import { getApps, initializeApp } from "firebase-admin/app";
import { getFirestore } from "firebase-admin/firestore";
import { test, expect, type Page } from "../playwright";
import { whiskies } from "../firebase/fixtures";
import { assertEmulatorEnvironment } from "../firebase/guard";
import { whiskyTypeLabels } from "../../src/whiskyjournal/whiskytypes";
import { getCredentials } from "./helpers";
import { BASE_URL } from "../ports.mts";

// Every test running at the same time shares the one journal, so this only
// changes a whisky it adds itself, with a name of its own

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

// Each rating is a set of radio buttons labelled with their values. The
// price goes up to 3 and the whisky rating up to 5, so the rating comes second.
// The radio buttons themselves are hidden, so this clicks the symbol that is
// their label.
async function rate(page: Page, rating: number, price: number) {
  const radios = [
    page.getByRole("radio", { name: String(price), exact: true }).first(),
    page.getByRole("radio", { name: String(rating), exact: true }).last(),
  ];
  for (const radio of radios) {
    const id = await radio.getAttribute("id");
    await page.locator(`label[for="${String(id)}"]`).click();
    await expect(radio).toBeChecked();
  }
}

function card(page: Page, name: string) {
  return page
    .locator(".mantine-Paper-root")
    .filter({ has: page.getByRole("heading", { name, exact: true }) });
}

test("Can add, edit and delete a whisky", async ({ page }) => {
  test.slow();
  const name = `Test whisky ${randomUUID().slice(0, 8)}`;

  await test.step("When a signed-in admin adds a whisky, it shows in the journal", async () => {
    await signInTo(page, "/admin/whiskyjournal/add");
    await page.getByLabel("Name").fill(name);
    // A new distillery can be typed, and an existing region picked
    await page
      .getByRole("combobox", { name: "Distillery" })
      .fill("Test distillery");
    await page
      .getByRole("combobox", { name: "Country (plus region if Scotland)" })
      .fill("irel");
    await page.getByRole("option", { name: "Ireland", exact: true }).click();
    await expect(
      page.getByRole("combobox", { name: "Country (plus region if Scotland)" }),
    ).toHaveValue("Ireland");
    await page.getByLabel("Age").fill("12");
    const type = page.getByRole("combobox", { name: "Whisky type" });
    await type.click();
    await expect(page.getByRole("option")).toHaveText(whiskyTypeLabels);
    await page.getByRole("option", { name: "Corn", exact: true }).click();
    await expect(type).toHaveAccessibleDescription(/maize-based/);
    // Choosing the same option again clears it, and its definition
    await type.click();
    await page.getByRole("option", { name: "Corn", exact: true }).click();
    await expect(type).toHaveValue("");
    await expect(page.getByText("maize-based")).toBeHidden();
    await type.click();
    await page.getByRole("option", { name: "Tennessee whiskey" }).click();
    await expect(type).toHaveAccessibleDescription(/maple charcoal/);

    // Comparing the types leaves what has been typed alone
    const guide = page.getByRole("button", {
      name: "View all whisky type definitions",
    });
    await guide.click();
    await expect(page.getByRole("term")).toHaveText(whiskyTypeLabels);
    await guide.click();
    await expect(page.getByRole("term").first()).toBeHidden();
    await expect(page.getByLabel("Name")).toHaveValue(name);
    await expect(type).toHaveValue("Tennessee whiskey");

    await page.getByLabel("ABV").fill("46");
    await rate(page, 4, 2);
    await page.getByLabel("Notes").fill("Added by a test");
    await Promise.all([
      page.waitForURL("/whiskyjournal"),
      page.getByRole("button", { name: "Add whisky" }).click(),
    ]);

    await expect(card(page, name)).toContainText("Added by a test");
    await expect(card(page, name)).toContainText("46%");
    await expect(card(page, name)).toContainText("Test distillery");
    await expect(card(page, name)).toContainText("Ireland");
    await card(page, name)
      .getByRole("button", {
        name: "Tennessee whiskey, whisky type definition",
      })
      .click();
    await expect(page.getByRole("dialog")).toContainText("maple charcoal");
    await page.keyboard.press("Escape");
  });

  await test.step("When they edit it, the change shows", async () => {
    await card(page, name)
      .getByRole("link", { name: `Edit ${name}` })
      .click();
    await expect(page.getByLabel("Name")).toHaveValue(name);
    const type = page.getByRole("combobox", { name: "Whisky type" });
    await expect(type).toHaveValue("Tennessee whiskey");
    await expect(type).toHaveAccessibleDescription(/maple charcoal/);
    await page.getByLabel("Notes").fill("Edited by a test");
    await Promise.all([
      page.waitForURL("/whiskyjournal"),
      page.getByRole("button", { name: "Update Whisky" }).click(),
    ]);
    await expect(card(page, name)).toContainText("Edited by a test");
  });

  await test.step("When they delete it, it is gone", async () => {
    await card(page, name)
      .getByRole("link", { name: `Edit ${name}` })
      .click();
    await page.getByRole("button", { name: "Delete Whisky" }).click();
    await Promise.all([
      page.waitForURL("/whiskyjournal"),
      page.getByRole("button", { name: "Confirm deletion" }).click(),
    ]);
    await expect(
      page.getByRole("heading", { name: "Talisker 10 Year Old" }),
    ).toBeVisible();
    await expect(card(page, name)).toHaveCount(0);
  });
});

// The forms can't save a type they don't know, so this writes one directly
test("A whisky with an unknown type is shown as stored", async ({ page }) => {
  const { projectId } = assertEmulatorEnvironment();
  const app = getApps()[0] ?? initializeApp({ projectId });
  const doc = getFirestore(app).collection("whiskies").doc();
  const name = `Unknown type ${randomUUID().slice(0, 8)}`;
  const updatedAt = new Date(); // Not the fixtures' date, which tests count
  await doc.create({ ...whiskies[0], name, grain: "Poitín", updatedAt });

  try {
    await page.goto("/whiskyjournal");
    await expect(card(page, name)).toContainText("Poitín");
    await expect(
      card(page, name).getByRole("button", { name: /Poitín/ }),
    ).toHaveCount(0);

    await signInTo(page, `/admin/whiskyjournal/${doc.id}/edit`);
    await page.getByRole("button", { name: "Update Whisky" }).click();
    await expect(page.getByText("Select a valid whisky type.")).toBeVisible();
    expect((await doc.get()).get("grain")).toBe("Poitín");
  } finally {
    await doc.delete();
  }
});

test("Editing a whisky that does not exist shows not found", async ({
  page,
}) => {
  await signInTo(page, "/admin");
  await page.goto("/admin/whiskyjournal/no-such-whisky/edit");
  await expect(page.getByText("Whisky not found (404)")).toBeVisible();
});
