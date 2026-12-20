import { expect, type Page } from "./playwright";

// Nothing on the page is wider than the window. Polled, as a page can take a
// moment to settle after it changes size
export async function expectNoSidewaysScroll(page: Page, message?: string) {
  await expect
    .poll(
      () =>
        page.evaluate(
          () =>
            document.documentElement.scrollWidth -
            document.documentElement.clientWidth,
        ),
      { message: message ?? "The page scrolls sideways" },
    )
    .toBeLessThanOrEqual(0);
}
