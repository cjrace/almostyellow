import { test, expect } from "../playwright";
import { submitLogin } from "./helpers";
import { BASE_URL, ENCODED_BASE_URL } from "../ports.mts";

test("Returns to the requested admin page without a sign-in error", async ({
  page,
}) => {
  await page.goto("/admin/holidays");
  await page.waitForURL(
    `**/admin/login?callbackUrl=${ENCODED_BASE_URL}%2Fadmin%2Fholidays`,
  );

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

  await submitLogin(page);
  await page.waitForURL("/admin/holidays", { timeout: 15_000 });

  await expect(page).toHaveTitle("Holidays | Almost Yellow");
  await expect(page.locator("h1")).toContainText("Our trips and holidays");
  expect(await alertMessages.jsonValue()).toEqual([]);
  await alertMessages.dispose();
});

test("Redirected back to a deep admin route with an id after login", async ({
  page,
}) => {
  await page.goto(
    "/admin/whiskyjournal/33675c13-6835-4cc8-b7de-2823b37ae78a/edit/",
  );
  await page.waitForURL(
    `**/admin/login?callbackUrl=${ENCODED_BASE_URL}%2Fadmin%2Fwhiskyjournal%2F33675c13-6835-4cc8-b7de-2823b37ae78a%2Fedit`,
  );

  await submitLogin(page);
  await page.waitForURL(
    "/admin/whiskyjournal/33675c13-6835-4cc8-b7de-2823b37ae78a/edit",
    { timeout: 15_000 },
  );
});

test("Does not honour an off-site callback URL", async ({ page }) => {
  await page.goto("/admin/login?callbackUrl=https://evil.example.com");

  await submitLogin(page);
  // Rejected callback URLs fall back to the same default landing page as
  // a plain /admin/login visit with no callbackUrl at all - crucially,
  // never the attacker-supplied https://evil.example.com.
  await page.waitForURL("/", { timeout: 15_000 });

  await expect(page).toHaveTitle("Almost Yellow");
});

test("Does not honour a callback URL outside the admin area", async ({
  page,
}) => {
  await page.goto(`/admin/login?callbackUrl=${BASE_URL}/some-other-page`);

  await submitLogin(page);
  await page.waitForURL("/", { timeout: 15_000 });

  await expect(page).toHaveTitle("Almost Yellow");
});
