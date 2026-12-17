import { test, expect } from "../playwright";
import { getCredentials } from "./helpers";
import { BASE_URL, ENCODED_BASE_URL } from "../ports.mts";

test("Returns to the requested admin page without a sign-in error", async ({
  page,
}) => {
  const { email, password } = getCredentials();

  await page.goto("/admin/holidays");
  await page.waitForURL(
    `**/admin/login?callbackUrl=${ENCODED_BASE_URL}%2Fadmin%2Fholidays`,
  );

  await page.getByPlaceholder("e.g. simply@thebest.co.uk").fill(email);
  await page.getByPlaceholder("Enter password").fill(password);

  // Record anything announced by the form before navigation removes it.
  const alertMessages = await page
    .locator("form")
    .getByRole("alert")
    .evaluateHandle((alert) => {
      const messages: string[] = [];
      const observer = new MutationObserver((records) => {
        for (const { addedNodes } of records) {
          for (const node of addedNodes) {
            const message = node.textContent?.trim();
            if (message) messages.push(message);
          }
        }
      });
      observer.observe(alert, { childList: true, subtree: true });
      return messages;
    });

  await Promise.all([
    page.waitForURL("/admin/holidays", { timeout: 15_000 }),
    page.getByRole("button", { name: "Log in" }).click(),
  ]);

  await expect(page).toHaveTitle("Holidays | Almost Yellow");
  await expect(page.locator("h1")).toContainText("Our trips and holidays");
  expect(await alertMessages.jsonValue()).toEqual([]);
  await alertMessages.dispose();
});

test("Redirected back to a deep admin route with an id after login", async ({
  page,
}) => {
  const { email, password } = getCredentials();

  await page.goto(
    "/admin/whiskyjournal/33675c13-6835-4cc8-b7de-2823b37ae78a/edit/",
  );
  await page.waitForURL(
    `**/admin/login?callbackUrl=${ENCODED_BASE_URL}%2Fadmin%2Fwhiskyjournal%2F33675c13-6835-4cc8-b7de-2823b37ae78a%2Fedit`,
  );

  await page.getByPlaceholder("e.g. simply@thebest.co.uk").fill(email);
  await page.getByPlaceholder("Enter password").fill(password);
  await Promise.all([
    page.waitForURL(
      "/admin/whiskyjournal/33675c13-6835-4cc8-b7de-2823b37ae78a/edit",
      { timeout: 15_000 },
    ),
    page.getByRole("button", { name: "Log in" }).click(),
  ]);
});

test("Does not honour an off-site callback URL", async ({ page }) => {
  const { email, password } = getCredentials();

  await page.goto("/admin/login?callbackUrl=https://evil.example.com");

  await page.getByPlaceholder("e.g. simply@thebest.co.uk").fill(email);
  await page.getByPlaceholder("Enter password").fill(password);
  await Promise.all([
    // Rejected callback URLs fall back to the same default landing page as
    // a plain /admin/login visit with no callbackUrl at all - crucially,
    // never the attacker-supplied https://evil.example.com.
    page.waitForURL("/", { timeout: 15_000 }),
    page.getByRole("button", { name: "Log in" }).click(),
  ]);

  await expect(page).toHaveTitle("Almost Yellow");
});

test("Does not honour a callback URL outside the admin area", async ({
  page,
}) => {
  const { email, password } = getCredentials();

  await page.goto(`/admin/login?callbackUrl=${BASE_URL}/some-other-page`);

  await page.getByPlaceholder("e.g. simply@thebest.co.uk").fill(email);
  await page.getByPlaceholder("Enter password").fill(password);
  await Promise.all([
    page.waitForURL("/", { timeout: 15_000 }),
    page.getByRole("button", { name: "Log in" }).click(),
  ]);

  await expect(page).toHaveTitle("Almost Yellow");
});
