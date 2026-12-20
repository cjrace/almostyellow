import type { Page } from "../playwright";
import { users } from "../firebase/fixtures";
import { BASE_URL } from "../ports.mts";

interface Credentials {
  email: string;
  password: string;
}

// Synthetic users that only exist in the Firebase Auth emulator
export function getCredentials() {
  return users.alice;
}

// Can sign in to Firebase, but is not on the allowlist
export function getUnauthorisedCredentials() {
  return users.mallory;
}

// The other authorised user, for tests that need two people
export function getSecondCredentials() {
  return users.bob;
}

// Fills in and sends the login form, on a page already showing it
export async function submitLogin(
  page: Page,
  { email, password }: Credentials = getCredentials(),
) {
  await page.getByPlaceholder("e.g. simply@thebest.co.uk").fill(email);
  await page.getByPlaceholder("Enter password").fill(password);
  await page.getByRole("button", { name: "Log in", exact: true }).click();
}

// The login page, set to go on to the given page. Game pages are only accepted
// as a path, and admin pages only as a full address
export function loginUrl(to: string) {
  if (to === "/") return "/admin/login";
  return `/admin/login?callbackUrl=${to.startsWith("/admin") ? BASE_URL : ""}${to}`;
}

// Signs in, as the first authorised user unless told otherwise, and lands on
// the given page, or the homepage
export async function signIn(
  page: Page,
  { to = "/", as = getCredentials() }: { to?: string; as?: Credentials } = {},
) {
  await page.goto(loginUrl(to));
  await submitLogin(page, as);
  await page.waitForURL(to, { timeout: 15_000 });
}
