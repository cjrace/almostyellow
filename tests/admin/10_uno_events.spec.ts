import {
  test,
  expect,
  goatcounterEvents as events,
  goatcounterHits as hits,
  goatcounterQueries as queries,
  openSecondDevice,
} from "../playwright";
import { signIn } from "./helpers";
import { createRoom, joinAsHost, joinFromLink } from "./unoroom";

// Only the host's accepted start counts as a round starting. The event is a
// fixed name: nothing from the room, such as its code or the players' names,
// is sent.
test.describe("A host starting an online Uno round", () => {
  test("sends one event when the room accepts the start, and the guest sends none", async ({
    page,
    browser,
  }) => {
    const guest = await openSecondDevice(browser);
    try {
      let code = "";
      await test.step("Given a host and a guest are in a room", async () => {
        await signIn(page);
        code = await createRoom(page);
        await joinAsHost(page, "Private-host-name");
        await joinFromLink(guest, code, "Private-guest-name");
        await expect.poll(() => hits(page)).toEqual(["/games/uno"]);
        // Making and joining a room sends nothing
        expect(await events(page)).toEqual([]);
        expect(await events(guest)).toEqual([]);
      });

      await test.step("When the host starts the round, one event is sent", async () => {
        await page.getByRole("button", { name: "Start the round" }).click();
        await expect(
          page.getByRole("list", { name: "Your hand, 7 cards" }),
        ).toBeVisible();
        await expect.poll(() => events(page)).toEqual(["game-start:uno"]);
        // The address holds the room code, which neither request carries
        expect(page.url()).toContain(`?room=${code}`);
        expect(await queries(page)).toEqual(["", ""]);
      });

      await test.step("Then the guest, who only saw the round begin, sent nothing", async () => {
        await expect(
          guest.getByRole("list", { name: "Your hand, 7 cards" }),
        ).toBeVisible();
        expect(await events(guest)).toEqual([]);
        expect(await events(page)).toEqual(["game-start:uno"]);
      });
    } finally {
      await guest.context().close();
    }
  });

  test("sends nothing when the room refuses the start", async ({
    page,
    browser,
  }) => {
    const guest = await openSecondDevice(browser);
    try {
      await signIn(page);
      const code = await createRoom(page);
      await joinAsHost(page);
      await joinFromLink(guest, code);
      await expect.poll(() => hits(page)).toEqual(["/games/uno"]);

      // The page's own start command goes out with a room version the room
      // has not reached, which it refuses as out of date
      let altered = 0;
      await page.route("**/games/uno*", async (route) => {
        const request = route.request();
        const body = request.postData() ?? "";
        if (
          request.method() !== "POST" ||
          !request.headers()["next-action"] ||
          !/"version":\d+/.test(body)
        ) {
          await route.continue();
          return;
        }
        altered++;
        await route.continue({
          postData: body.replace(/"version":\d+/, '"version":99999'),
        });
      });

      await page.getByRole("button", { name: "Start the round" }).click();
      await expect(
        page.getByText("The room changed. Review it and try again."),
      ).toBeVisible();
      expect(altered).toBe(1);
      expect(await events(page)).toEqual([]);
    } finally {
      await guest.context().close();
    }
  });
});
