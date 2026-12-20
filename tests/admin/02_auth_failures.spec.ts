import { test, expect } from "../playwright";
import {
  getCredentials,
  getUnauthorisedCredentials,
  signIn,
  submitLogin,
} from "./helpers";

test("Rejects a wrong password", async ({ page }) => {
  await page.goto("/admin/login");
  await submitLogin(page, {
    ...getCredentials(),
    password: "not-the-password",
  });

  await expect(page.getByText("Invalid credentials.")).toBeVisible();
  await expect(page).toHaveURL("/admin/login");

  // Still locked out of the admin area
  await page.goto("/admin/chopinliszt");
  await page.waitForURL("**/admin/login?callbackUrl=**");
});

test("Rejects an unknown user", async ({ page }) => {
  await page.goto("/admin/login");
  await submitLogin(page, {
    email: "nobody@example.com",
    password: "not-the-password",
  });

  await expect(page.getByText("Invalid credentials.")).toBeVisible();
  await expect(page).toHaveURL("/admin/login");
});

test("Rejects a Firebase account that is not on the allowlist", async ({
  page,
}) => {
  await page.goto("/admin/login");
  await submitLogin(page, getUnauthorisedCredentials());

  await expect(page.getByText("Invalid credentials.")).toBeVisible();
  await expect(page).toHaveURL("/admin/login");

  await page.goto("/admin/chopinliszt");
  await page.waitForURL("**/admin/login?callbackUrl=**");
});

test("An expired session on an open page leads back to sign-in", async ({
  page,
}) => {
  await signIn(page, { to: "/admin/chopinliszt" });
  await expect(page.getByText("Limes")).toBeVisible();

  // The session goes while the page stays open. The list checks it whenever
  // the page comes back into view, as when switching back to the tab.
  await page.context().clearCookies({ name: "__session" });
  await page.evaluate(() => {
    document.dispatchEvent(new Event("visibilitychange"));
  });

  await page.waitForURL("/admin/login");
  await page.goto("/admin/chopinliszt");
  await page.waitForURL("**/admin/login?callbackUrl=**");
});

test("Signing out locks the admin area again", async ({ page }) => {
  await signIn(page, { to: "/admin" });
  await page.getByRole("button", { name: "Sign out" }).click();
  await expect(page).toHaveURL("/");

  await page.goto("/admin/chopinliszt");
  await page.waitForURL("**/admin/login?callbackUrl=**");
  await expect(page.getByText("Limes")).not.toBeVisible();
});
