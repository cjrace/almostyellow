import { randomUUID } from "node:crypto";
import {
  test as base,
  expect,
  openSecondDevice,
  type Page,
} from "../playwright";
import { database } from "../firebase/admin";
import { getCredentials, getSecondCredentials, signIn } from "./helpers";

// Alice and Bob each have the list open in their own browser, as on two
// phones. Every test running at the same time shares the one list, so each
// test only adds and changes items with names of its own.

export const test = base.extend<{ bobPage: Page }>({
  bobPage: async ({ browser }, use) => {
    const page = await openSecondDevice(browser);
    await use(page);
    await page.context().close();
  },
});

// Firestore retries with a growing delay after losing the connection, so
// changes made offline can take a while to arrive
export const SYNC = { timeout: 30_000 };

export async function openList(page: Page, as = getCredentials()) {
  await signIn(page, { to: "/admin/chopinliszt", as });
  // Only shown once the list has loaded
  await expect(
    page.getByRole("button", { name: "Add new item(s)" }),
  ).toBeVisible();
}

export async function openBothLists(alice: Page, bob: Page) {
  await Promise.all([openList(alice), openList(bob, getSecondCredentials())]);
}

export async function addItems(page: Page, ...texts: string[]) {
  await page.getByRole("button", { name: "Add new item(s)" }).click();
  await page
    .getByPlaceholder("Add new items, one per line...")
    .fill(texts.join("\n"));
  await page
    .getByRole("button", { name: "Add item(s) and close modal" })
    .click();
  for (const text of texts) await expect(item(page, text)).toBeVisible();
}

// Waits until everything on the page has been saved, so only changes made
// from here on are left waiting
export async function goOffline(page: Page) {
  // The visible warning is delayed by a second, so its absence is not an ACK.
  await expect(page.locator("#add-items")).not.toHaveAttribute(
    "data-pending",
    SYNC,
  );
  await page.context().setOffline(true);
}

// What Firestore has saved for an item, read from the emulator. The page's
// "Not synced yet" label only shows once a change has been waiting for a
// second, so its absence does not mean the change has been saved.
export async function savedItem(id: string | null) {
  const saved = await database()
    .doc(`shoppingItems/${String(id)}`)
    .get();
  return (
    (saved.data() as
      { checked: boolean; order: number; updatedBy: string } | undefined) ??
    null
  );
}

export function uniqueName(label: string) {
  return `${label} ${randomUUID().slice(0, 8)}`;
}

export function item(page: Page, text: string) {
  return page.getByRole("checkbox", { name: text, exact: true });
}

// The given items, in the order the page shows them
export async function shownOrder(page: Page, texts: string[]) {
  const labels = await page
    .getByRole("checkbox")
    .evaluateAll((boxes) =>
      boxes.map(
        (box) => (box as HTMLInputElement).labels?.[0]?.textContent ?? "",
      ),
    );
  return labels.filter((label) => texts.includes(label));
}

// The button that opens and closes an extra list. Its name starts with the
// list's name and goes on to say how many items are left to get.
export function listHeading(page: Page, name: string) {
  return page.getByRole("button", { name: new RegExp(`^${name}`) });
}

export async function expandList(page: Page, name: string) {
  await listHeading(page, name).click();
  await expect(listHeading(page, name)).toHaveAttribute(
    "aria-expanded",
    "true",
  );
}

// Creating a list opens the add dialog with the list chosen. Closing it
// leaves the list open and empty, with focus on its heading.
export async function startList(page: Page, name: string) {
  await page.getByRole("button", { name: "New list" }).click();
  await page.getByRole("textbox", { name: "List name" }).fill(name);
  await page.getByRole("button", { name: "Create list" }).click();
  const dialog = page.getByRole("dialog", { name: "Add new items" });
  await expect(
    dialog.getByRole("combobox", { name: "List", exact: true }),
  ).toHaveValue(name);
  await expect(
    dialog.getByPlaceholder("Add new items, one per line..."),
  ).toBeFocused();
}

export async function createList(page: Page, name: string) {
  await startList(page, name);
  await page.keyboard.press("Escape");
  await expect(listHeading(page, name)).toBeFocused();
  await expect(listHeading(page, name)).toHaveAttribute(
    "aria-expanded",
    "true",
  );
}

export async function chooseList(page: Page, list: string) {
  const option = page.getByRole("option", { name: list, exact: true });
  // The menu can close again while the dialog is still opening, and a press
  // closes it if it is already open
  await expect(async () => {
    if (!(await option.isVisible()))
      await page.getByRole("combobox", { name: "List", exact: true }).click();
    await expect(option).toBeVisible({ timeout: 1_000 });
  }).toPass();
  await option.click();
}

export async function addItemsToList(
  page: Page,
  list: string,
  ...texts: string[]
) {
  await page.getByRole("button", { name: "Add new item(s)" }).click();
  await chooseList(page, list);
  await page
    .getByPlaceholder("Add new items, one per line...")
    .fill(texts.join("\n"));
  await page
    .getByRole("button", { name: "Add item(s) and close modal" })
    .click();
  for (const text of texts) await expect(item(page, text)).toBeVisible();
}
