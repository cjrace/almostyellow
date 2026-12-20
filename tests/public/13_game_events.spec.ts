import {
  test,
  expect,
  goatcounterEvents as events,
  goatcounterHits as hits,
  goatcounterStub,
  type Page,
} from "../playwright";

// The GoatCounter script is stubbed in tests/playwright.ts, which records page
// paths and event names apart. Each game sends one fixed name when a round
// starts and nothing else: no names, room codes or settings.

// Opens a game and waits for its page view, so the script is ready
async function open(page: Page, path: string) {
  await page.goto(path);
  await expect.poll(() => hits(page)).toEqual([path]);
  expect(await events(page)).toEqual([]);
}

test.describe("A player starting a game", () => {
  test("Boom Boom Pirate sends one event each time they start", async ({
    page,
  }) => {
    await open(page, "/games/boomboompirate");
    await page.getByLabel("Number of ropes").fill("5");
    await page.getByRole("button", { name: "Start Game", exact: true }).click();
    await expect
      .poll(() => events(page))
      .toEqual(["game-start:boom-boom-pirate"]);

    await test.step("When they pull a rope, nothing more is sent", async () => {
      await page.getByRole("button", { name: "Rope 1", exact: true }).click();
      await expect(
        page.getByRole("button", { name: "Rope 1", exact: true }),
      ).toBeDisabled();
      expect(await events(page)).toEqual(["game-start:boom-boom-pirate"]);
    });

    await test.step("When they restart, it waits for the next start", async () => {
      await page
        .getByRole("button", { name: "Restart Game", exact: true })
        .click();
      await expect(page.getByLabel("Number of ropes")).toBeVisible();
      expect(await events(page)).toHaveLength(1);
      await page
        .getByRole("button", { name: "Start Game", exact: true })
        .click();
      await expect
        .poll(() => events(page))
        .toEqual([
          "game-start:boom-boom-pirate",
          "game-start:boom-boom-pirate",
        ]);
    });
    expect(await hits(page)).toEqual(["/games/boomboompirate"]);
  });

  test("Suits sends one event for a new game and one for a replay", async ({
    page,
  }) => {
    await open(page, "/games/suits");
    await page.getByLabel("Player 1 name").fill("Private-name-one");
    await page.getByLabel("Player 2 name").fill("Private-name-two");
    await page.getByRole("button", { name: "Start game" }).click();
    await expect.poll(() => events(page)).toEqual(["game-start:suits"]);

    await test.step("When they play every turn, nothing more is sent", async () => {
      for (let turn = 0; turn < 13; turn++) {
        await page.locator("label").filter({ hasText: "Hearts" }).click();
        await page.getByRole("button", { name: "Reveal four cards" }).click();
      }
      await expect(page.locator("#suits_turn")).toHaveText("Game over");
      expect(await events(page)).toEqual(["game-start:suits"]);
    });

    await test.step("When they play again with the same players, it is sent again", async () => {
      await page
        .getByRole("button", { name: "Play again with same players" })
        .click();
      await expect
        .poll(() => events(page))
        .toEqual(["game-start:suits", "game-start:suits"]);
    });
  });

  test("Snakes and Ladders sends one event when the game starts", async ({
    page,
  }) => {
    await open(page, "/games/snakesandladders");
    await page.getByLabel("Name of player 1:").fill("Private-name-one");
    await page.getByRole("button", { name: "Start game!" }).click();
    await expect
      .poll(() => events(page))
      .toEqual(["game-start:snakes-and-ladders"]);

    await page.getByRole("button", { name: /Roll Dice/ }).click();
    await expect(page.getByRole("button", { name: /Roll Dice/ })).toBeVisible();
    expect(await events(page)).toEqual(["game-start:snakes-and-ladders"]);
  });

  for (const { path, name } of [
    { path: "/games/redorblack", name: "game-start:red-or-black" },
    { path: "/games/irishbingo", name: "game-start:irish-bingo" },
  ]) {
    test(`${path} sends one event for each deck, on its first card`, async ({
      page,
    }) => {
      await open(page, path);
      const draw = page.getByRole("button", { name: "Draw a card" });

      await test.step("When they draw several cards, one event is sent", async () => {
        await draw.click();
        await draw.click();
        await draw.click();
        await expect.poll(() => events(page)).toEqual([name]);
      });

      await test.step("When they shuffle a new deck, nothing is sent until the first card", async () => {
        await page.getByRole("button", { name: "Shuffle new deck" }).click();
        await expect(
          page.getByRole("button", { name: "Shuffle new deck" }),
        ).toBeDisabled();
        expect(await events(page)).toEqual([name]);
        await draw.click();
        await expect.poll(() => events(page)).toEqual([name, name]);
      });
      expect(await hits(page)).toEqual([path]);
    });
  }

  test("Cow race sends one event for each race started, not for cancelling", async ({
    page,
  }) => {
    await open(page, "/games/cowrace");
    await page.getByRole("button", { name: "Start race" }).click();
    await expect.poll(() => events(page)).toEqual(["game-start:cow-race"]);

    await page.getByRole("button", { name: "Cancel race" }).click();
    await expect(
      page.getByRole("button", { name: "Start race" }),
    ).toBeVisible();
    expect(await events(page)).toEqual(["game-start:cow-race"]);

    await page.getByRole("button", { name: "Start race" }).click();
    await expect
      .poll(() => events(page))
      .toEqual(["game-start:cow-race", "game-start:cow-race"]);
  });
});

test.describe("GoatCounter's script", () => {
  test("A start before the script has loaded is sent once it has", async ({
    page,
  }) => {
    let release: () => void = () => undefined;
    const loaded = new Promise<void>((resolve) => {
      release = resolve;
    });
    await page.route("https://gc.zgo.at/count.js", async (route) => {
      await loaded;
      await route.fulfill({
        contentType: "application/javascript",
        body: goatcounterStub,
      });
    });
    await page.goto("/games/redorblack", { waitUntil: "commit" });
    await page.getByRole("button", { name: "Draw a card" }).click();
    await expect(page.getByText("You drew the")).toBeVisible();
    expect(await events(page)).toEqual([]);

    release();
    await expect.poll(() => events(page)).toEqual(["game-start:red-or-black"]);
    expect(await hits(page)).toEqual(["/games/redorblack"]);
  });

  test("A blocked script leaves the game working, with nothing sent", async ({
    page,
  }) => {
    const errors: string[] = [];
    page.on("pageerror", (error) => errors.push(error.message));
    await page.route("https://gc.zgo.at/count.js", (route) => route.abort());
    await page.goto("/games/redorblack");
    await page.getByRole("button", { name: "Draw a card" }).click();
    await expect(page.getByText("You drew the")).toBeVisible();
    await page.getByRole("button", { name: "Shuffle new deck" }).click();
    await page.getByRole("button", { name: "Draw a card" }).click();
    await expect(page.getByText("You drew the")).toBeVisible();
    expect(errors).toEqual([]);
    expect(await events(page)).toEqual([]);
    expect(await hits(page)).toEqual([]);
  });
});
