import { expect, type Page } from "../playwright";
import { database } from "../firebase/admin";
import {
  addItemsToList,
  createList,
  expandList,
  item,
  openBothLists,
  openList,
  savedItem,
  SYNC,
  test,
  uniqueName,
} from "./chopinliszt";

// Items still to get can be put in a different order, by dragging them or from
// the menu a tap on an item's handle opens, and the other phone sees the new
// order. Each test makes a list of its own.
//
// Files run in order of name, and this one is numbered to come after the sync
// tests. Several of those add items to the main list, which moves the rows
// below it and can upset a drag under way at the same time.

// Signs in twice per test, which takes longer than the default allows
test.beforeEach(() => {
  test.slow();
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

// The order Firestore has saved for each of the given items
async function savedOrders(page: Page, texts: string[]) {
  return Promise.all(
    texts.map(async (text) => {
      const id = await item(page, text).getAttribute("id");
      return (await savedItem(id))?.order;
    }),
  );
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

test(
  "An item can be moved between two with no room between them",
  { tag: "@no-android" },
  async ({ page }) => {
    const aisle = uniqueName("Aisle");
    const bread = uniqueName("Bread");
    const cheese = uniqueName("Cheese");
    const eggs = uniqueName("Eggs");
    const names = [bread, cheese, eggs];
    await openList(page);
    await createList(page, aisle);
    await addItemsToList(page, aisle, ...names);

    // Many moves between the same two items end with no number left between
    // them, as when they share one
    for (const name of [bread, cheese]) {
      const id = await item(page, name).getAttribute("id");
      await expect.poll(() => savedItem(id), SYNC).not.toBeNull();
      // Straight into the emulator, skipping the rules
      await database()
        .doc(`shoppingItems/${String(id)}`)
        .update({ order: 1000 });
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
  },
);
