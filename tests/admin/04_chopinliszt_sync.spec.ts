import { randomUUID } from "node:crypto";
import {
  test as base,
  expect,
  type Page,
  waitsForHydration,
} from "../playwright";
import { getCredentials, getSecondCredentials } from "./helpers";
import { users } from "../firebase/fixtures";
import { BASE_URL, FIRESTORE_BROWSER_HOST } from "../ports.mts";

// How the list behaves for the people using it, each tested below:
//
// - A change on one phone shows on the other without a refresh.
// - Without signal for more than a second, a message says you're offline.
//   Changes still show straight away, and any not saved after a second are
//   marked "Not synced yet". They save once the phone is back online. They
//   are only kept while the list is open, so closing the app before they
//   save loses them. Leaving or reloading the page asks first, but swiping
//   the app away on a phone does not.
// - The list can't be opened without signal, so open it before going into
//   the shop and keep it open. Trying anyway says it needs a connection.
// - If both people change the same item, the change that saves last wins.
//   Someone who was offline usually saves last, as their change only arrives
//   when they reconnect.
// - If one person deletes an item, it stays deleted. A change to it from the
//   other person's phone is dropped, and they see a message saying so.
// - Below the main list are extra lists, collapsed when the page opens, though
//   one opened earlier in the tab stays open after a reload. Either person can
//   create, rename and delete them, and add, tick and clear items on them as
//   on the main list. Deleting a list asks first, and deletes its items. An
//   item added offline to a list deleted meanwhile is dropped, and the add
//   dialog says when its list has been deleted on the other device.
// - Items still to get can be put in a different order, by dragging them or
//   from the menu a tap on an item's handle opens, and the other phone sees
//   the new order.
// - The same menu moves an item to another list, and the other phone sees it
//   move.
//
// Alice and Bob each have the list open in their own browser, as on two
// phones. Every test running at the same time shares the one list, so each
// test only adds and changes items with names of its own.

const test = base.extend<{ bobPage: Page }>({
  bobPage: async ({ browser }, use) => {
    const context = await browser.newContext({
      baseURL: `${BASE_URL}/`,
    });
    await use(waitsForHydration(await context.newPage()));
    await context.close();
  },
});

// Signs in twice per test, which takes longer than the default allows
test.beforeEach(() => {
  test.slow();
});

// Firestore retries with a growing delay after losing the connection, so
// changes made offline can take a while to arrive
const SYNC = { timeout: 30_000 };

async function openList(
  page: Page,
  { email, password }: { email: string; password: string },
) {
  await page.goto(`/admin/login?callbackUrl=${BASE_URL}/admin/chopinliszt`);
  await page.getByPlaceholder("e.g. simply@thebest.co.uk").fill(email);
  await page.getByPlaceholder("Enter password").fill(password);
  await Promise.all([
    page.waitForURL("/admin/chopinliszt", { timeout: 15_000 }),
    page.getByRole("button", { name: "Log in" }).click(),
  ]);
  // Only shown once the list has loaded
  await expect(
    page.getByRole("button", { name: "Add new item(s)" }),
  ).toBeVisible();
}

async function openBothLists(alice: Page, bob: Page) {
  await Promise.all([
    openList(alice, getCredentials()),
    openList(bob, getSecondCredentials()),
  ]);
}

async function addItems(page: Page, ...texts: string[]) {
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
async function goOffline(page: Page) {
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
async function savedItem(id: string | null) {
  const host = String(process.env.FIRESTORE_EMULATOR_HOST);
  const project = String(process.env.FIREBASE_PROJECT_ID);
  const response = await fetch(
    `http://${host}/v1/projects/${project}/databases/(default)/documents/shoppingItems/${String(id)}`,
    { headers: { Authorization: "Bearer owner" } },
  );
  return response.ok
    ? ((await response.json()) as {
        fields: {
          checked: { booleanValue: boolean };
          order: { integerValue?: string; doubleValue?: number };
          updatedBy: { stringValue: string };
        };
      })
    : null;
}

// Sets an item's order straight in the emulator, skipping the rules
async function setSavedOrder(id: string | null, order: number) {
  const host = String(process.env.FIRESTORE_EMULATOR_HOST);
  const project = String(process.env.FIREBASE_PROJECT_ID);
  const response = await fetch(
    `http://${host}/v1/projects/${project}/databases/(default)/documents/shoppingItems/${String(id)}?updateMask.fieldPaths=order&currentDocument.exists=true`,
    {
      method: "PATCH",
      headers: {
        Authorization: "Bearer owner",
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ fields: { order: { integerValue: order } } }),
    },
  );
  expect(response.ok).toBe(true);
}

// The order Firestore has saved for each of the given items
async function savedOrders(page: Page, texts: string[]) {
  return Promise.all(
    texts.map(async (text) => {
      const saved = await savedItem(await item(page, text).getAttribute("id"));
      const order = saved?.fields.order;
      return Number(order?.integerValue ?? order?.doubleValue);
    }),
  );
}

function uniqueName(label: string) {
  return `${label} ${randomUUID().slice(0, 8)}`;
}

function item(page: Page, text: string) {
  return page.getByRole("checkbox", { name: text, exact: true });
}

test("Changes on one device show on the other without a refresh", async ({
  page,
  bobPage,
}) => {
  const milk = uniqueName("Milk");
  await openBothLists(page, bobPage);

  await addItems(page, milk);
  await expect(item(bobPage, milk)).toBeVisible();

  await item(bobPage, milk).click();
  await expect(item(page, milk)).toBeChecked();

  await page.getByRole("button", { name: `Delete ${milk}` }).click();
  await expect(item(bobPage, milk)).toBeHidden();
});

for (const shortcut of ["Control+Enter", "Meta+Enter"]) {
  test(`${shortcut} in the add dialog adds the items and closes it`, async ({
    page,
  }) => {
    const flour = uniqueName("Flour");
    await openList(page, getCredentials());

    await page.getByRole("button", { name: "Add new item(s)" }).click();
    await page.getByPlaceholder("Add new items, one per line...").fill(flour);
    await page.keyboard.press(shortcut);

    await expect(item(page, flour)).toBeVisible();
    await expect(
      page.getByPlaceholder("Add new items, one per line..."),
    ).toBeHidden();
  });
}

test("Both people can change different items at the same time", async ({
  page,
  bobPage,
}) => {
  const apples = uniqueName("Apples");
  const pears = uniqueName("Pears");
  await openBothLists(page, bobPage);
  await addItems(page, apples, pears);
  await expect(item(bobPage, pears)).toBeVisible();

  await Promise.all([item(page, apples).click(), item(bobPage, pears).click()]);

  for (const list of [page, bobPage]) {
    await expect(item(list, apples)).toBeChecked();
    await expect(item(list, pears)).toBeChecked();
  }
});

test("Changes made offline sync after reconnecting", async ({
  page,
  bobPage,
}) => {
  const bread = uniqueName("Bread");
  const eggs = uniqueName("Eggs");
  const jam = uniqueName("Jam");
  await test.step("Given Alice and Bob both have the list open", async () => {
    await openBothLists(page, bobPage);
    await addItems(page, bread, eggs);
    await expect(item(bobPage, eggs)).toBeVisible();
  });

  await test.step("When Alice goes offline and makes changes, they show at once marked as not synced", async () => {
    await goOffline(page);
    await expect(page.getByText("You're offline")).toBeVisible();
    await item(page, bread).click();
    await addItems(page, jam);
    // Shown straight away, but marked as waiting
    await expect(item(page, bread)).toBeChecked();
    await expect(item(page, jam)).toBeVisible();
    await expect(page.getByText("Not synced yet")).toHaveCount(2);
  });

  await test.step("While Alice is offline, Bob's changes still work and he does not see hers", async () => {
    await item(bobPage, eggs).click();
    await expect(item(bobPage, eggs)).toBeChecked();
    await expect(item(bobPage, bread)).not.toBeChecked();
  });

  await test.step("When Alice reconnects, both lists catch up", async () => {
    await page.context().setOffline(false);
    await expect(item(bobPage, jam)).toBeVisible(SYNC);
    await expect(item(bobPage, bread)).toBeChecked();
    await expect(item(page, eggs)).toBeChecked(SYNC);
    await expect(page.getByText("Not synced yet")).toHaveCount(0);
    await expect(page.getByText("You're offline")).toBeHidden();
  });
});

test("Leaving with changes not yet saved asks first", async ({ page }) => {
  const rice = uniqueName("Rice");
  await openList(page, getCredentials());
  await addItems(page, rice);

  await goOffline(page);
  await item(page, rice).click();
  await expect(page.getByText("Not synced yet")).toHaveCount(1);

  const dialog = page.waitForEvent("dialog");
  void page.close({ runBeforeUnload: true });
  expect((await dialog).type()).toBe("beforeunload");
  await (await dialog).dismiss();
  await expect(item(page, rice)).toBeChecked();
});

test.describe("Someone leaving Chopin Liszt", () => {
  for (const destination of [
    { name: "Home", path: "/", heading: "Almost Yellow" },
    { name: "Admin", path: "/admin", heading: "Admin" },
  ]) {
    test(`can cancel the ${destination.name} breadcrumb and save their pending change`, async ({
      page,
      bobPage,
    }) => {
      const rice = uniqueName("Rice");
      const firestoreRequest = (url: URL) =>
        url.host === FIRESTORE_BROWSER_HOST;

      await test.step("Given an unsent change while the rest of the site is reachable", async () => {
        await openBothLists(page, bobPage);
        await addItems(page, rice);
        await expect(item(bobPage, rice)).toBeVisible();

        // Drop the existing Firestore connection and block its retries, while
        // keeping page navigation online so a failed request cannot mask the bug.
        await page.route(firestoreRequest, (route) => route.abort());
        await page.context().setOffline(true);
        await page.context().setOffline(false);
        await item(page, rice).click();
        await expect(page.getByText("Not synced yet")).toHaveCount(1);
      });

      await test.step("When they cancel the warning, the list keeps their change", async () => {
        const dialog = page.waitForEvent("dialog", { timeout: 10_000 });
        const click = page
          .getByRole("link", { name: destination.name, exact: true })
          .click({ noWaitAfter: true });
        const warning = await dialog;
        expect(warning.type()).toBe("beforeunload");
        await warning.dismiss();
        await click;

        await expect(page).toHaveURL("/admin/chopinliszt");
        await expect(item(page, rice)).toBeChecked();
        await expect(item(bobPage, rice)).not.toBeChecked();
      });

      await test.step("Then reconnecting saves the change and they can leave without a warning", async () => {
        await page.unroute(firestoreRequest);
        await expect(item(bobPage, rice)).toBeChecked(SYNC);
        await expect(page.getByText("Not synced yet")).toHaveCount(0);

        const warnings: string[] = [];
        page.on("dialog", async (dialog) => {
          warnings.push(dialog.type());
          await dialog.dismiss();
        });
        await page
          .getByRole("link", { name: destination.name, exact: true })
          .click();
        await expect(page).toHaveURL(destination.path);
        await expect(page.getByRole("heading", { level: 1 })).toHaveText(
          destination.heading,
        );
        expect(warnings).toEqual([]);
      });
    });
  }
});

// Logs in and opens the list, with the signal dropping before the list can be
// fetched
async function openWithoutSignal(page: Page) {
  const listPage = (url: URL) => url.pathname === "/admin/chopinliszt";
  await page.route(listPage, async (route) => {
    if (route.request().method() !== "POST") {
      await route.continue();
      return;
    }
    await page.context().setOffline(true);
    await route.abort("internetdisconnected");
  });
  await page.goto(`/admin/login?callbackUrl=${BASE_URL}/admin/chopinliszt`);
  const { email, password } = getCredentials();
  await page.getByPlaceholder("e.g. simply@thebest.co.uk").fill(email);
  await page.getByPlaceholder("Enter password").fill(password);
  await page.getByRole("button", { name: "Log in" }).click();
}

test("Opening the list without signal says it needs a connection", async ({
  page,
}) => {
  await openWithoutSignal(page);

  await expect(
    page.getByText("The list needs a connection to open"),
  ).toBeVisible();
});

// A phone on a weak signal, and a browser that has not yet noticed the signal
// go, can both still say they are online when the request fails
test("Opening the list says it needs a connection even while the browser still reports being online", async ({
  page,
}) => {
  await page.addInitScript(() => {
    Object.defineProperty(Navigator.prototype, "onLine", {
      configurable: true,
      get: () => true,
    });
  });
  await openWithoutSignal(page);

  await expect(
    page.getByText("The list needs a connection to open"),
  ).toBeVisible();
});

test("An item deleted on another device stays deleted", async ({
  page,
  bobPage,
}) => {
  const soap = uniqueName("Soap");
  await openBothLists(page, bobPage);
  await addItems(page, soap);
  await expect(item(bobPage, soap)).toBeVisible();

  await goOffline(page);
  await item(page, soap).click();
  await expect(item(page, soap)).toBeChecked();

  const soapId = await item(page, soap).getAttribute("id");
  await bobPage.getByRole("button", { name: `Delete ${soap}` }).click();
  await expect(item(bobPage, soap)).toBeHidden();
  // Alice must not reconnect until the delete has been saved
  await expect.poll(() => savedItem(soapId)).toBeNull();

  // Alice's change is refused rather than bringing the item back
  await page.context().setOffline(false);
  await expect(item(page, soap)).toBeHidden(SYNC);
  await expect(page.getByText("A change could not be saved")).toBeVisible(SYNC);
  await expect(item(bobPage, soap)).toBeHidden();
});

test("When both change the same item, the change saved last wins", async ({
  page,
  bobPage,
}) => {
  const tea = uniqueName("Tea");
  await openBothLists(page, bobPage);
  await addItems(page, tea);
  await expect(item(bobPage, tea)).toBeVisible();

  // Alice ticks it offline, then Bob ticks and unticks it online
  await goOffline(page);
  await item(page, tea).click();
  const teaId = await item(page, tea).getAttribute("id");
  await item(bobPage, tea).click();
  await expect(item(bobPage, tea)).toBeChecked();
  await item(bobPage, tea).click();
  await expect(item(bobPage, tea)).not.toBeChecked();
  // Bob's changes have reached Firestore, and Alice's is still waiting
  await expect
    .poll(async () => {
      const saved = (await savedItem(teaId))?.fields;
      return [saved?.checked.booleanValue, saved?.updatedBy.stringValue];
    })
    .toEqual([false, users.bob.uid]);
  await expect(page.getByText("Not synced yet")).toHaveCount(1);

  // Alice's change reaches Firestore last, so both end up ticked
  await page.context().setOffline(false);
  await expect(item(bobPage, tea)).toBeChecked(SYNC);
  await expect(item(page, tea)).toBeChecked();
  await expect(page.getByText("Not synced yet")).toHaveCount(0);
});

// The button that opens and closes an extra list. Its name starts with the
// list's name and goes on to say how many items are left to get.
function listHeading(page: Page, name: string) {
  return page.getByRole("button", { name: new RegExp(`^${name}`) });
}

async function expandList(page: Page, name: string) {
  await listHeading(page, name).click();
  await expect(listHeading(page, name)).toHaveAttribute(
    "aria-expanded",
    "true",
  );
}

// The values of one field across a collection, as Firestore has saved them
async function savedValues(collectionName: string, field: string) {
  const host = String(process.env.FIRESTORE_EMULATOR_HOST);
  const project = String(process.env.FIREBASE_PROJECT_ID);
  const response = await fetch(
    `http://${host}/v1/projects/${project}/databases/(default)/documents/${collectionName}?pageSize=1000`,
    { headers: { Authorization: "Bearer owner" } },
  );
  const { documents = [] } = (await response.json()) as {
    documents?: {
      fields: Record<string, { stringValue?: string } | undefined>;
    }[];
  };
  return documents.map((document) => document.fields[field]?.stringValue);
}

// Creating a list opens the add dialog with the list chosen. Closing it
// leaves the list open and empty, with focus on its heading.
async function startList(page: Page, name: string) {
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

async function createList(page: Page, name: string) {
  await startList(page, name);
  await page.keyboard.press("Escape");
  await expect(listHeading(page, name)).toBeFocused();
  await expect(listHeading(page, name)).toHaveAttribute(
    "aria-expanded",
    "true",
  );
}

async function chooseList(page: Page, list: string) {
  await page.getByRole("combobox", { name: "List", exact: true }).click();
  await page.getByRole("option", { name: list, exact: true }).click();
}

async function addItemsToList(page: Page, list: string, ...texts: string[]) {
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

test("Extra lists start collapsed", async ({ page }) => {
  await openList(page, getCredentials());
  const hardware = listHeading(page, "Hardware");
  await expect(hardware).toHaveAttribute("aria-expanded", "false");
  await expect(hardware).toContainText("1 to get");
  await expect(item(page, "Light bulbs")).toBeHidden();

  await hardware.click();
  await expect(item(page, "Light bulbs")).toBeVisible();
});

test("An extra list can be created, filled, renamed and deleted on one device and the other sees each change", async ({
  page,
  bobPage,
}) => {
  const garden = uniqueName("Garden");
  const shed = uniqueName("Shed");
  const seeds = uniqueName("Seeds");
  const compost = uniqueName("Compost");
  await openBothLists(page, bobPage);

  await test.step("When Alice creates a list and adds to it, Bob sees it collapsed", async () => {
    await createList(page, garden);
    await expect(listHeading(bobPage, garden)).toContainText("Empty");
    await addItemsToList(page, garden, seeds, compost);
    await expect(listHeading(bobPage, garden)).toContainText("2 to get");
    await expect(item(bobPage, seeds)).toBeHidden();
  });

  await test.step("When Bob opens it and ticks an item, Alice sees it ticked", async () => {
    await expandList(bobPage, garden);
    await item(bobPage, seeds).click();
    await expect(item(page, seeds)).toBeChecked();
    await expect(listHeading(page, garden)).toContainText("1 to get");
    // Items on an extra list stay off the main list
    await expect(item(page, seeds)).toHaveCount(1);
  });

  await test.step("When Alice renames it, Bob sees the new name", async () => {
    await page.getByRole("button", { name: `Options for ${garden}` }).click();
    await page.getByRole("menuitem", { name: "Rename" }).click();
    const name = page.getByRole("textbox", { name: "List name" });
    await expect(name).toHaveValue(garden);
    await name.fill(shed);
    await page.keyboard.press("Enter");
    await expect(listHeading(bobPage, shed)).toBeVisible();
    await expect(item(bobPage, compost)).toBeVisible();
  });

  await test.step("When Bob deletes it, he is asked first, then it goes for both with its items", async () => {
    await bobPage.getByRole("button", { name: `Options for ${shed}` }).click();
    await bobPage.getByRole("menuitem", { name: "Delete" }).click();
    const dialog = bobPage.getByRole("dialog", { name: `Delete ${shed}?` });
    await expect(dialog).toContainText(
      "along with 1 item still to get and 1 completed item",
    );
    await dialog.getByRole("button", { name: "Cancel" }).click();
    await expect(item(bobPage, compost)).toBeVisible();

    await bobPage.getByRole("button", { name: `Options for ${shed}` }).click();
    await bobPage.getByRole("menuitem", { name: "Delete" }).click();
    await dialog.getByRole("button", { name: "Delete list" }).click();
    await expect(
      bobPage.getByRole("button", { name: "New list" }),
    ).toBeFocused();
    for (const list of [page, bobPage]) {
      await expect(
        list.getByRole("button", { name: `Options for ${shed}` }),
      ).toBeHidden();
      await expect(item(list, compost)).toBeHidden();
    }
    await expect
      .poll(() => savedValues("shoppingLists", "name"))
      .not.toContain(shed);
    const savedItems = await savedValues("shoppingItems", "text");
    expect(savedItems).not.toContain(seeds);
    expect(savedItems).not.toContain(compost);
  });
});

test("An item added offline to a list deleted on another device is dropped", async ({
  page,
  bobPage,
}) => {
  const loft = uniqueName("Loft");
  const boxes = uniqueName("Boxes");
  await openBothLists(page, bobPage);
  await createList(page, loft);
  await expandList(bobPage, loft);

  await goOffline(page);
  await addItemsToList(page, loft, boxes);

  await bobPage.getByRole("button", { name: `Options for ${loft}` }).click();
  await bobPage.getByRole("menuitem", { name: "Delete" }).click();
  await bobPage.getByRole("button", { name: "Delete list" }).click();
  await expect(
    bobPage.getByRole("button", { name: `Options for ${loft}` }),
  ).toBeHidden();
  await expect
    .poll(() => savedValues("shoppingLists", "name"))
    .not.toContain(loft);

  await page.context().setOffline(false);
  await expect(page.getByText("A change could not be saved")).toBeVisible(SYNC);
  await expect(item(page, boxes)).toBeHidden();
  await expect(item(bobPage, boxes)).toBeHidden();
});

test("An extra list opened earlier stays open after a reload", async ({
  page,
}) => {
  await openList(page, getCredentials());
  await expandList(page, "Hardware");
  await page.reload();
  await expect(listHeading(page, "Hardware")).toHaveAttribute(
    "aria-expanded",
    "true",
  );
  await expect(item(page, "Light bulbs")).toBeVisible();
});

test("A new list can be filled straight away, and ticked items cleared", async ({
  page,
}) => {
  const party = uniqueName("Party");
  const balloons = uniqueName("Balloons");
  const candles = uniqueName("Candles");
  await openList(page, getCredentials());

  await test.step("When Alice creates a list, she can fill it straight away", async () => {
    await startList(page, party);
    await page
      .getByPlaceholder("Add new items, one per line...")
      .fill(`${balloons}\n${candles}`);
    await page
      .getByRole("button", { name: "Add item(s) and close modal" })
      .click();
    await expect(listHeading(page, party)).toContainText("2 to get");
    await expect(listHeading(page, party)).toBeFocused();
  });

  await test.step("When she ticks both and clears them, the list is empty", async () => {
    await item(page, balloons).click();
    // Ticking moves the other item up, so wait or the next click can miss
    await expect(listHeading(page, party)).toContainText("1 to get");
    await item(page, candles).click();
    await expect(listHeading(page, party)).toContainText("All done");
    await page
      .getByRole("button", { name: `Clear completed from ${party}` })
      .click();
    await expect(item(page, balloons)).toBeHidden();
    await expect(item(page, candles)).toBeHidden();
    await expect(listHeading(page, party)).toContainText("Empty");
    await expect(listHeading(page, party)).toBeFocused();
  });
});

test("The add dialog says when its list was deleted on another device, and keeps what was typed", async ({
  page,
  bobPage,
}) => {
  const attic = uniqueName("Attic");
  const lamp = uniqueName("Lamp");
  await openBothLists(page, bobPage);
  await startList(page, attic);
  const text = page.getByPlaceholder("Add new items, one per line...");
  await text.fill(lamp);

  await bobPage.getByRole("button", { name: `Options for ${attic}` }).click();
  await bobPage.getByRole("menuitem", { name: "Delete" }).click();
  await bobPage.getByRole("button", { name: "Delete list" }).click();

  await expect(
    page.getByText(
      "This list was deleted on another device. Choose another list.",
    ),
  ).toBeVisible();
  await page
    .getByRole("button", { name: "Add item(s) and close modal" })
    .click();
  await expect(text).toHaveValue(lamp);

  await chooseList(page, "Food shop");
  await page
    .getByRole("button", { name: "Add item(s) and close modal" })
    .click();
  await expect(item(bobPage, lamp)).toBeVisible();
});

// The given items, in the order the page shows them
async function shownOrder(page: Page, texts: string[]) {
  const labels = await page
    .getByRole("checkbox")
    .evaluateAll((boxes) =>
      boxes.map(
        (box) => (box as HTMLInputElement).labels?.[0]?.textContent ?? "",
      ),
    );
  return labels.filter((label) => texts.includes(label));
}

// How far below the list's heading each of the given items is, counting where
// a drag or an animation has moved it to. Measured from the heading, as other
// tests add and remove items and lists above it at the same time.
async function itemTops(page: Page, list: string, texts: string[]) {
  return page.getByRole("checkbox").evaluateAll(
    (boxes, { list, names }) => {
      const heading = [
        ...document.querySelectorAll("[data-list-heading]"),
      ].find((element) => element.textContent.includes(list));
      const from = heading?.getBoundingClientRect().top ?? NaN;
      return names.map((name) => {
        const box = boxes.find(
          (box) => (box as HTMLInputElement).labels?.[0]?.textContent === name,
        );
        return (box?.getBoundingClientRect().top ?? NaN) - from;
      });
    },
    { list, names: texts },
  );
}

// A row can settle towards its final slot when the pointer lets go. Measure
// how far it goes outside the interval between its position at release and
// its final position, which catches a jump back to its old slot.
async function watchForDropOvershoot(
  page: Page,
  list: string,
  texts: string[],
) {
  const stop = await page.evaluateHandle(
    ({ list, names }) => {
      const heading = [
        ...document.querySelectorAll("[data-list-heading]"),
      ].find((element) => element.textContent.includes(list));
      const boxes = [
        ...document.querySelectorAll<HTMLInputElement>(
          'input[type="checkbox"]',
        ),
      ];
      const rows = names.map((name) =>
        boxes.find((box) => box.labels?.[0]?.textContent === name),
      );
      const tops = () => {
        const from = heading?.getBoundingClientRect().top ?? NaN;
        return rows.map(
          (row) => (row?.getBoundingClientRect().top ?? NaN) - from,
        );
      };
      const start = tops();
      const ranges = start.map((top) => ({ min: top, max: top }));
      const sample = () => {
        tops().forEach((top, index) => {
          const range = ranges[index];
          range.min = Math.min(range.min, top);
          range.max = Math.max(range.max, top);
        });
        frame = requestAnimationFrame(sample);
      };
      let frame = requestAnimationFrame(sample);
      return () => {
        cancelAnimationFrame(frame);
        return Math.max(
          ...tops().map((end, index) =>
            Math.max(
              Math.min(start[index], end) - ranges[index].min,
              ranges[index].max - Math.max(start[index], end),
            ),
          ),
        );
      };
    },
    { list, names: texts },
  );
  return async () => {
    try {
      return await stop.evaluate((finish) => finish());
    } finally {
      await stop.dispose();
    }
  };
}

// Drags with small mouse steps, as dnd-kit follows pointer moves rather than
// the drop alone. Wait for the rows to slide aside before releasing the item.
async function drag(
  page: Page,
  list: string,
  from: string,
  onto: string,
  position: string,
  order: string[],
) {
  const handle = page.getByRole("button", { name: `Move ${from}` });
  const target = item(page, onto);
  // Mouse positions are within the window, so the items must be on screen,
  // and away from its edges, where dnd-kit scrolls the page while dragging
  await target.evaluate((element) => {
    element.scrollIntoView({ block: "center" });
  });
  const start = await handle.boundingBox();
  const end = await target.boundingBox();
  if (!start || !end) throw new Error("Nothing to drag");
  const x = start.x + start.width / 2;
  await page.mouse.move(x, start.y + start.height / 2);
  await page.mouse.down();
  await page.mouse.move(x, end.y + end.height / 2 + 5, { steps: 10 });
  await expect(
    page.getByRole("status").filter({ hasText: `${from} is at` }),
  ).toHaveText(`${from} is at ${position}.`);
  let last: number[] = [];
  await expect
    .poll(
      async () => {
        const previous = last;
        last = await itemTops(page, list, order);
        return JSON.stringify(last) === JSON.stringify(previous);
      },
      { intervals: [300] },
    )
    .toBe(true);
  const overshoot = await watchForDropOvershoot(page, list, order);
  await page.mouse.up();
  await expect.poll(() => shownOrder(page, order)).toEqual(order);
  // Observe a full drop animation before measuring the rows' final positions.
  await page.waitForTimeout(600);
  return overshoot();
}

test("Items can be reordered on one device and the other sees the new order", async ({
  page,
  bobPage,
}) => {
  // A list of its own, so items other tests add cannot get in between
  const aisle = uniqueName("Aisle");
  const bread = uniqueName("Bread");
  const cheese = uniqueName("Cheese");
  const eggs = uniqueName("Eggs");
  const names = [bread, cheese, eggs];
  await openBothLists(page, bobPage);
  await createList(page, aisle);
  await addItemsToList(page, aisle, ...names);
  // The add dialog gives focus back to its button once it has closed, which
  // would close a menu opened before then
  await expect(page.locator("#add-items")).toBeFocused();
  await expandList(bobPage, aisle);
  await expect(item(bobPage, eggs)).toBeVisible();

  await test.step("When Alice taps an item's handle and moves it up, Bob sees it move", async () => {
    await page.getByRole("button", { name: `Move ${eggs}` }).click();
    await expect(
      page.getByRole("menuitem", { name: "Move down" }),
    ).toBeDisabled();
    await page.getByRole("menuitem", { name: "Move up" }).click();
    await expect
      .poll(() => shownOrder(bobPage, names))
      .toEqual([bread, eggs, cheese]);
    await expect(
      page.getByRole("status").filter({ hasText: "Moved" }),
    ).toHaveText(`Moved ${eggs} to 2 of 3.`);
  });

  await test.step("When Bob drags an item down, Alice sees it move", async () => {
    const order = [eggs, cheese, bread];
    expect(
      await drag(bobPage, aisle, bread, cheese, "3 of 3", order),
    ).toBeLessThan(15);
    await expect.poll(() => shownOrder(page, names)).toEqual(order);
  });

  await test.step("When Alice moves an item with the keyboard, Bob sees it move", async () => {
    const handle = page.getByRole("button", { name: `Move ${bread}` });
    // dnd-kit measures the list after each key, so wait for what a screen
    // reader would hear before pressing the next
    const heard = page.getByRole("status").filter({ hasText: bread });
    await handle.focus();
    await page.keyboard.press("Space");
    await expect(handle).toHaveAttribute("aria-pressed", "true");
    await page.keyboard.press("ArrowUp");
    await expect(heard).toHaveText(`${bread} is at 2 of 3.`);
    await page.keyboard.press("ArrowUp");
    await expect(heard).toHaveText(`${bread} is at 1 of 3.`);
    await page.keyboard.press("Space");
    await expect(heard).toHaveText(`Dropped ${bread} at 1 of 3.`);
    await expect
      .poll(() => shownOrder(bobPage, names))
      .toEqual([bread, eggs, cheese]);
    await expect(handle).toBeFocused();
  });

  await test.step("Then the order is kept after reloading", async () => {
    await bobPage.reload();
    // Still open, as he opened it earlier in this tab
    await expect(item(bobPage, bread)).toBeVisible();
    await expect
      .poll(() => shownOrder(bobPage, names))
      .toEqual([bread, eggs, cheese]);
  });
});

test("An item can be moved between two with no room between them", async ({
  page,
}) => {
  const aisle = uniqueName("Aisle");
  const bread = uniqueName("Bread");
  const cheese = uniqueName("Cheese");
  const eggs = uniqueName("Eggs");
  const names = [bread, cheese, eggs];
  await openList(page, getCredentials());
  await createList(page, aisle);
  await addItemsToList(page, aisle, ...names);

  // Many moves between the same two items end with no number left between
  // them, as when they share one
  for (const name of [bread, cheese]) {
    const id = await item(page, name).getAttribute("id");
    await expect.poll(() => savedItem(id), SYNC).not.toBeNull();
    await setSavedOrder(id, 1000);
  }
  // Loads the list again with the new orders
  await page.reload();
  await expect(item(page, eggs)).toBeVisible();
  // Items sharing an order can be shown either way round
  const [first, second, last] = await shownOrder(page, names);
  expect(last).toBe(eggs);

  await page.getByRole("button", { name: `Move ${eggs}` }).click();
  await page.getByRole("menuitem", { name: "Move up" }).click();
  await expect
    .poll(() => shownOrder(page, names))
    .toEqual([first, eggs, second]);
  // All three are renumbered together
  await expect
    .poll(() => savedOrders(page, [first, eggs, second]))
    .toEqual([1000, 1001, 1002]);
});

test("Focus stays on an item when another is added on the other device", async ({
  page,
  bobPage,
}) => {
  const aisle = uniqueName("Aisle");
  const bread = uniqueName("Bread");
  const cheese = uniqueName("Cheese");
  await openBothLists(page, bobPage);
  await createList(page, aisle);
  await addItemsToList(page, aisle, bread);
  // The only item on its list still has a handle, to move it to another list
  const handle = page.getByRole("button", { name: `Move ${bread}` });
  await expect(handle).toBeVisible();
  await expect(handle).toHaveAccessibleDescription(
    "Tap, or press enter, to move the item to another list.",
  );
  // The add dialog gives focus back to its button once it has closed
  await expect(page.locator("#add-items")).toBeFocused();
  await item(page, bread).focus();

  await expandList(bobPage, aisle);
  await addItemsToList(bobPage, aisle, cheese);
  await expect(item(page, cheese)).toBeVisible();
  await expect(handle).toHaveAccessibleDescription(
    /Move up, Move down and moving it to another list/,
  );
  await expect(item(page, bread)).toBeFocused();

  // And when it is the only one left again
  await item(bobPage, cheese).click();
  await expect(
    page.getByRole("button", { name: `Move ${cheese}` }),
  ).toBeHidden();
  await expect(item(page, bread)).toBeFocused();
});

test("An item can be moved to another list and the other device sees it move", async ({
  page,
  bobPage,
}) => {
  const aisle = uniqueName("Aisle");
  const bread = uniqueName("Bread");
  const cheese = uniqueName("Cheese");
  await openBothLists(page, bobPage);
  await createList(page, aisle);
  await addItemsToList(page, aisle, bread, cheese);
  // The add dialog gives focus back to its button once it has closed, which
  // would close a menu opened before then
  await expect(page.locator("#add-items")).toBeFocused();
  await expandList(bobPage, aisle);
  await expect(item(bobPage, bread)).toBeVisible();
  const id = await item(page, bread).getAttribute("id");

  await test.step("When Alice moves an item to the main list, Bob sees it there", async () => {
    await page.getByRole("button", { name: `Move ${bread}` }).click();
    await page.getByRole("menuitem", { name: "Move to Food shop" }).click();
    await expect(
      page.getByRole("status").filter({ hasText: "Moved" }),
    ).toHaveText(`Moved ${bread} to Food shop.`);
    // Focus goes to the item left behind
    await expect(item(page, cheese)).toBeFocused();
    await expect
      .poll(async () => (await savedItem(id))?.fields, SYNC)
      .not.toHaveProperty("listId");
    await expect(
      bobPage
        .getByRole("button", { name: new RegExp(`^${aisle}`) })
        .filter({ hasText: "1 to get" }),
    ).toBeVisible();
    await expect(item(bobPage, bread)).toBeVisible();
  });

  await test.step("When Bob moves it back, Alice sees it at the bottom of the list", async () => {
    // From the keyboard, where Enter opens the menu
    await bobPage.getByRole("button", { name: `Move ${bread}` }).focus();
    await bobPage.keyboard.press("Enter");
    const destination = bobPage.getByRole("menuitem", {
      name: `Move to ${aisle}`,
      exact: true,
    });
    // The menu focuses its first option as it opens, so wait for that first
    await expect(bobPage.locator('[role="menuitem"]:focus')).toHaveCount(1);
    await destination.focus();
    await expect(destination).toBeFocused();
    await bobPage.keyboard.press("Enter");
    await expect
      .poll(() => shownOrder(page, [bread, cheese]))
      .toEqual([cheese, bread]);
    await expect(
      page
        .getByRole("button", { name: new RegExp(`^${aisle}`) })
        .filter({ hasText: "2 to get" }),
    ).toBeVisible();
  });
});

test("The menu stays open when its handle scrolls off the screen", async ({
  page,
}) => {
  const aisle = uniqueName("Aisle");
  const bread = uniqueName("Bread");
  // Short enough that the top of the page leaves the new list out of sight
  await page.setViewportSize({ width: 390, height: 500 });
  await openList(page, getCredentials());
  await createList(page, aisle);
  await addItemsToList(page, aisle, bread);
  // The add dialog gives focus back to its button once it has closed
  await expect(page.locator("#add-items")).toBeFocused();

  const handle = page.getByRole("button", { name: `Move ${bread}` });
  await handle.click();
  const option = page.getByRole("menuitem", { name: "Move to Food shop" });
  await expect(option).toBeVisible();
  // Moving through a long menu with the arrow keys can scroll this far
  await page.evaluate(() => {
    window.scrollTo(0, 0);
  });
  await expect(handle).not.toBeInViewport();
  // The menu would hide a moment after the scroll, not at once
  await page.waitForTimeout(500);
  await expect(option).toBeVisible();
});
