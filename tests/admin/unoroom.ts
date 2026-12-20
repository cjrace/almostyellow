import { expect, type Page } from "../playwright";

// Setting up an online Uno room through the page, as players do

// Creates a room on the signed-in host's page and returns its code
export async function createRoom(page: Page) {
  await page.goto("/games/uno");
  await page.getByRole("button", { name: "Create a room" }).click();
  const menu = page.getByRole("button", { name: /^Room \w{4}, options$/ });
  await expect(menu).toBeVisible();
  return (await menu.innerText()).slice(5);
}

// The host takes a seat in the room they have created
export async function joinAsHost(page: Page, name = "Cam") {
  await page.getByLabel("Your player name").fill(name);
  await page.getByRole("button", { name: "Join as a player" }).click();
  await expect(
    page.getByRole("heading", { name: "Waiting to start" }),
  ).toBeVisible();
}

// A guest joins from the room's link. beforeJoining runs on the name form
export async function joinFromLink(
  guest: Page,
  code: string,
  name = "Laura",
  beforeJoining?: () => Promise<void>,
) {
  await guest.goto(`/games/uno?room=${code}`);
  await expect(
    guest.getByRole("heading", { name: `Join room ${code}` }),
  ).toBeVisible();
  await beforeJoining?.();
  await guest.getByLabel("Your name", { exact: true }).fill(name);
  await guest.getByRole("button", { name: "Join room" }).click();
  await expect(
    guest.getByRole("heading", { name: "Waiting to start" }),
  ).toBeVisible();
}
