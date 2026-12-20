import { randomUUID } from "node:crypto";
import { test, expect } from "../playwright";
import { expectNoUnexpectedAxeViolations, schemes, useScheme } from "../axe";
import { films, whiskies } from "../firebase/fixtures";
import { signIn, submitLogin } from "./helpers";
import {
  addItemsToList,
  createList,
  openList,
  shownOrder,
  uniqueName,
} from "./chopinliszt";

// Fills in a fixture ID for pages with one in the path
function url(route: string) {
  return route
    .replace("films/[id]", `films/${films[0].id}`)
    .replace("whiskyjournal/[id]", `whiskyjournal/${whiskies[0].id}`);
}

for (const scheme of schemes) {
  test.describe(`${scheme} scheme`, { tag: "@desktop" }, () => {
    test.beforeEach(async ({ page }) => {
      await useScheme(page, scheme);
    });

    test("Login page passes accessibility checks, with and without an error", async ({
      page,
    }) => {
      await page.goto("/admin/login");
      await expect(page.locator("h1")).toBeVisible();
      await expectNoUnexpectedAxeViolations(page, { soft: true });

      await submitLogin(page, {
        email: "missing@example.com",
        password: "invalid-password",
      });
      await expect(page.locator("main").getByRole("alert")).toHaveText(
        "Invalid credentials.",
      );
      await expectNoUnexpectedAxeViolations(page);
    });

    // Signing in is slow, so one test looks at every page in turn
    test("Admin pages pass accessibility checks", async ({ page }) => {
      test.slow();
      await signIn(page);
      for (const route of [
        "/admin/chopinliszt",
        "/admin/films/[id]/edit",
        "/admin/whiskyjournal/add",
        "/admin/whiskyjournal/[id]/edit",
        "/admin/holidays",
        "/admin/worldmap",
      ]) {
        await test.step(route, async () => {
          await page.goto(url(route));
          await expect(page.locator("h1")).toBeVisible();
          await expectNoUnexpectedAxeViolations(page, { soft: true });
        });
      }
    });

    test("World map admin passes accessibility checks with a continent open", async ({
      page,
    }) => {
      await signIn(page);
      await page.goto("/admin/worldmap");
      await page.getByText("Not been yet", { exact: true }).click();
      await page.getByRole("button", { name: /^Europe/ }).click();
      await expect(
        page.getByRole("table", { name: "Countries in Europe" }),
      ).toBeVisible();
      await expectNoUnexpectedAxeViolations(page);
    });

    test("Deletion confirmations have named controls and return focus", async ({
      page,
    }) => {
      await signIn(page);
      for (const [route, button] of [
        [`/admin/films/${films[0].id}/edit`, "Delete Film"],
        [`/admin/whiskyjournal/${whiskies[0].id}/edit`, "Delete Whisky"],
      ]) {
        await page.goto(route);
        const trigger = page.getByRole("button", { name: button, exact: true });
        await trigger.focus();
        await page.keyboard.press("Enter");
        const dialog = page.getByRole("dialog", { name: "Confirm Deletion" });
        await expect(dialog).toBeVisible();
        await expect(
          dialog.getByRole("button", { name: "Close deletion confirmation" }),
        ).toBeVisible();
        await expectNoUnexpectedAxeViolations(page);
        await page.keyboard.press("Escape");
        await expect(dialog).toBeHidden();
        await expect(trigger).toBeFocused();
      }
    });

    test("Whisky type help on the add form passes accessibility checks", async ({
      page,
    }) => {
      await signIn(page);
      await page.goto("/admin/whiskyjournal/add");
      await page.getByRole("button", { name: "Add whisky" }).click();
      await expect(page.getByText("Select a valid whisky type.")).toBeVisible();
      await page.getByRole("combobox", { name: "Whisky type" }).click();
      await page.getByRole("option", { name: "Rye", exact: true }).click();
      await page
        .getByRole("button", { name: "View all whisky type definitions" })
        .click();
      await expect(page.getByRole("term").first()).toBeVisible();
      await expectNoUnexpectedAxeViolations(page);
    });

    test("Whisky suggestions can be chosen by keyboard", async ({ page }) => {
      await signIn(page);
      await page.goto("/admin/whiskyjournal/add");
      const distillery = page.getByRole("combobox", { name: "Distillery" });
      await distillery.focus();
      await page.keyboard.type("tal");
      const suggestions = page.getByRole("listbox");
      await expect(
        suggestions.getByRole("option", { name: "Talisker" }),
      ).toBeVisible();
      await expectNoUnexpectedAxeViolations(page);

      await page.keyboard.press("ArrowDown");
      await page.keyboard.press("Enter");
      await expect(distillery).toHaveValue("Talisker");
      await expect(suggestions).toBeHidden();
      await expect(distillery).toBeFocused();

      await page.keyboard.press("Backspace");
      await expect(suggestions).toBeVisible();
      await page.keyboard.press("Escape");
      await expect(suggestions).toBeHidden();
      await expect(distillery).toBeFocused();
    });

    test("Shopping list add dialog passes accessibility checks with an input error", async ({
      page,
    }) => {
      await signIn(page);
      await page.goto("/admin/chopinliszt");
      const trigger = page.getByRole("button", { name: "Add new item(s)" });
      await trigger.click();
      await expect(
        page.getByRole("dialog", { name: "Add new items" }),
      ).toBeVisible();
      await expectNoUnexpectedAxeViolations(page);
      await page
        .getByPlaceholder("Add new items, one per line...")
        .fill("x".repeat(501));
      await page
        .getByRole("button", { name: "Add item(s) and close modal" })
        .click();
      await expect(
        page.getByText(/Each item must be .* characters or fewer/),
      ).toBeVisible();
      await expectNoUnexpectedAxeViolations(page);
      await page.keyboard.press("Escape");
      await expect(trigger).toBeFocused();
    });

    // The list is shared with other tests, so this adds and removes items of
    // its own
    test("An item's handle and its move menu pass accessibility checks", async ({
      page,
    }) => {
      const first = `Move check ${randomUUID()}`;
      const second = `Move check ${randomUUID()}`;
      await signIn(page);
      await page.goto("/admin/chopinliszt");
      await page.getByRole("button", { name: "Add new item(s)" }).click();
      await page
        .getByPlaceholder("Add new items, one per line...")
        .fill(`${first}\n${second}`);
      await page
        .getByRole("button", { name: "Add item(s) and close modal" })
        .click();

      // Wait for the add dialog to give focus back before using the handle
      await expect(page.locator("#add-items")).toBeFocused();
      const move = page.getByRole("button", { name: `Move ${second}` });
      await move.click();
      await expect(
        page.getByRole("menuitem", { name: "Move up" }),
      ).toBeVisible();
      await expect(
        page.getByRole("menuitem", { name: "Move to Hardware" }),
      ).toBeVisible();
      await expectNoUnexpectedAxeViolations(page);
      await page.keyboard.press("Escape");
      await expect(move).toBeFocused();

      // From the keyboard the handle picks the item up rather than opening
      // the menu
      await page.keyboard.press("Space");
      await expect(move).toHaveAttribute("aria-pressed", "true");
      await expect(
        page.getByRole("menuitem", { name: "Move up" }),
      ).toBeHidden();
      await expectNoUnexpectedAxeViolations(page);
      await page.keyboard.press("Escape");

      await page.getByRole("button", { name: `Delete ${first}` }).click();
      await page.getByRole("button", { name: `Delete ${second}` }).click();
    });

    test("Extra lists and their dialogs pass accessibility checks and return focus", async ({
      page,
    }) => {
      await signIn(page);
      await page.goto("/admin/chopinliszt");

      await test.step("An open list", async () => {
        const heading = page.getByRole("button", { name: /^Hardware/ });
        await heading.focus();
        await page.keyboard.press("Enter");
        await expect(heading).toHaveAttribute("aria-expanded", "true");
        await expect(
          page.getByRole("checkbox", { name: "Light bulbs" }),
        ).toBeVisible();
        await expectNoUnexpectedAxeViolations(page);
      });

      await test.step("The new list dialog with an error", async () => {
        const trigger = page.getByRole("button", { name: "New list" });
        await trigger.click();
        const dialog = page.getByRole("dialog", { name: "New list" });
        await expect(
          dialog.getByRole("textbox", { name: "List name" }),
        ).toBeFocused();
        await page.keyboard.press("Enter");
        await expect(
          dialog.getByText("Enter a name for the list."),
        ).toBeVisible();
        await expectNoUnexpectedAxeViolations(page);
        await page.keyboard.press("Escape");
        await expect(trigger).toBeFocused();
      });

      await test.step("The list's menu and the rename and delete dialogs", async () => {
        const options = page.getByRole("button", {
          name: "Options for Hardware",
        });
        await options.focus();
        await page.keyboard.press("Enter");
        await expect(
          page.getByRole("menuitem", { name: "Rename" }),
        ).toBeVisible();
        await expectNoUnexpectedAxeViolations(page);

        await page.getByRole("menuitem", { name: "Rename" }).click();
        const rename = page.getByRole("dialog", { name: "Rename Hardware" });
        await expect(
          rename.getByRole("textbox", { name: "List name" }),
        ).toHaveValue("Hardware");
        await expectNoUnexpectedAxeViolations(page);
        await page.keyboard.press("Escape");
        await expect(options).toBeFocused();

        await page.keyboard.press("Enter");
        await page.getByRole("menuitem", { name: "Delete" }).click();
        const confirm = page.getByRole("dialog", { name: "Delete Hardware?" });
        await expect(confirm).toContainText("along with 1 item still to get");
        await expectNoUnexpectedAxeViolations(page);
        await confirm.getByRole("button", { name: "Cancel" }).click();
        await expect(options).toBeFocused();
      });
    });
  });
}

// Ticking moves an item to the other list and deleting removes it, so the
// list puts keyboard focus back rather than losing it. The list is shared
// with other tests, so this only touches items of its own.
test(
  "Keyboard focus stays in the shopping list",
  { tag: "@phone" },
  async ({ page }) => {
    const first = `Focus test ${randomUUID()}`;
    const second = `Focus test ${randomUUID()}`;
    await signIn(page);
    await page.goto("/admin/chopinliszt");
    await page.getByRole("button", { name: "Add new item(s)" }).click();
    await page
      .getByPlaceholder("Add new items, one per line...")
      .fill(`${first}\n${second}`);
    await page
      .getByRole("button", { name: "Add item(s) and close modal" })
      .click();

    // Wait for the add dialog to give focus back, or it takes it from the box
    await expect(page.locator("#add-items")).toBeFocused();
    const box = page.getByRole("checkbox", { name: first });
    await box.focus();
    await page.keyboard.press("Space");
    await expect(box).toBeChecked();
    await expect(box).toBeFocused();

    await page.getByRole("button", { name: `Delete ${first}` }).focus();
    await page.keyboard.press("Enter");
    await expect(box).toHaveCount(0);
    await expect(page.locator("main *:focus")).toHaveCount(1);

    await page.getByRole("button", { name: `Delete ${second}` }).click();
  },
);

test(
  "Items move without sliding when reduced motion is preferred",
  { tag: "@desktop" },
  async ({ page }) => {
    const list = uniqueName("Motion test");
    const first = uniqueName("Bread");
    const second = uniqueName("Cheese");
    const names = [first, second];
    await openList(page);
    await createList(page, list);
    await addItemsToList(page, list, ...names);

    await expect(page.locator("#add-items")).toBeFocused();
    const region = page.getByRole("region", { name: `${list} 2 to get` });
    const move = region.getByRole("button", { name: `Move ${second}` });
    const status = region.getByRole("status").filter({ hasText: second });

    for (const [reducedMotion, key, position, order] of [
      ["no-preference", "ArrowUp", 1, [second, first]],
      ["reduce", "ArrowDown", 2, names],
    ] as const) {
      await page.emulateMedia({ reducedMotion });
      await move.focus();
      await page.keyboard.press("Space");
      await expect(move).toHaveAttribute("aria-pressed", "true");

      // Record a real slide even if it finishes before Playwright can check.
      const motion = await region.evaluateHandle((element) => {
        const controller = new AbortController();
        let slid = false;
        element.addEventListener(
          "transitionrun",
          (event) => {
            if (
              event instanceof TransitionEvent &&
              event.propertyName === "transform"
            )
              slid = true;
          },
          { signal: controller.signal },
        );
        return {
          hasSlid: () => slid,
          stop: () => {
            controller.abort();
          },
        };
      });
      try {
        await page.keyboard.press(key);
        await expect(status).toHaveText(
          `${second} is at ${String(position)} of 2.`,
        );
        if (reducedMotion === "no-preference") {
          await expect
            .poll(() => motion.evaluate((value) => value.hasSlid()))
            .toBe(true);
        }
        await page.keyboard.press("Space");
        await expect.poll(() => shownOrder(page, names)).toEqual(order);
        // Give the browser a frame to report any transition from the drop.
        await page.evaluate(
          () =>
            new Promise<void>((resolve) => {
              requestAnimationFrame(() => {
                requestAnimationFrame(() => {
                  resolve();
                });
              });
            }),
        );
        expect(await motion.evaluate((value) => value.hasSlid())).toBe(
          reducedMotion === "no-preference",
        );
      } finally {
        await motion.evaluate((value) => {
          value.stop();
        });
        await motion.dispose();
      }
    }

    await page.getByRole("button", { name: `Options for ${list}` }).click();
    await page.getByRole("menuitem", { name: "Delete" }).click();
    await page.getByRole("button", { name: "Delete list" }).click();
  },
);

// Moving an item from the menu its handle opens puts focus back on that
// handle, ready to move it again
test(
  "Focus returns to an item's handle after moving it from the menu",
  { tag: "@phone" },
  async ({ page }) => {
    const first = `Move test ${randomUUID()}`;
    const second = `Move test ${randomUUID()}`;
    await signIn(page);
    await page.goto("/admin/chopinliszt");
    await page.getByRole("button", { name: "Add new item(s)" }).click();
    await page
      .getByPlaceholder("Add new items, one per line...")
      .fill(`${first}\n${second}`);
    await page
      .getByRole("button", { name: "Add item(s) and close modal" })
      .click();

    // Wait for the add dialog to give focus back before using the handle
    await expect(page.locator("#add-items")).toBeFocused();
    const move = page.getByRole("button", { name: `Move ${second}` });
    const moveUp = page.getByRole("menuitem", { name: "Move up" });
    // Another test changing the shared list can move the row as it is tapped
    await expect(async () => {
      await move.tap();
      await expect(moveUp).toBeVisible({ timeout: 1_000 });
    }).toPass();
    await moveUp.tap();
    await expect(move).toBeFocused();
    await expect(
      page.getByRole("status").filter({ hasText: second }),
    ).toContainText("Moved");

    await page.getByRole("button", { name: `Delete ${first}` }).click();
    await page.getByRole("button", { name: `Delete ${second}` }).click();
  },
);
