// Playwright, with pages that wait for React to take over after loading.
// Import test and expect from here rather than @playwright/test.
//
// Safari can fire the load event before React has hydrated the page, and
// hydrating puts every form field back to its starting value, so a test that
// types straight away loses what it typed. src/components/hydrated.tsx marks
// <html> once React has hydrated.
import {
  test as base,
  type Browser,
  type BrowserContext,
  type Page,
} from "@playwright/test";
import { BASE_URL } from "./ports.mts";

export * from "@playwright/test";

// Makes goto and reload on this page wait until React has hydrated it. Use it
// on pages a test opens itself with newPage()
export function waitsForHydration(page: Page) {
  const goto = page.goto.bind(page);
  const reload = page.reload.bind(page);
  const hydrated = () =>
    page.locator("html[data-hydrated]").waitFor({ state: "attached" });

  page.goto = async (...args) => {
    const response = await goto(...args);
    await hydrated();
    return response;
  };
  page.reload = async (...args) => {
    const response = await reload(...args);
    await hydrated();
    return response;
  };
  return page;
}

// A page in a browser of its own, as on another person's phone. It shares no
// sign-in with the test's page. Close its context when finished with it
export async function openSecondDevice(browser: Browser) {
  const context = await browser.newContext({ baseURL: `${BASE_URL}/` });
  await stubGoatCounter(context);
  return waitsForHydration(await context.newPage());
}

// Stands in for GoatCounter's script in every test. Page paths it is asked to
// count go in window.__goatcounterHits, and event names in
// window.__goatcounterEvents, so a test can check each on its own. Like the
// real script, it adds the page's query string through get_data, and what
// would be sent is kept in window.__goatcounterQueries.
export const goatcounterStub = `window.goatcounter = {
  get_data(vars) {
    return { p: vars.path, e: !!vars.event, q: location.search };
  },
  count(vars) {
    const data = window.goatcounter.get_data(vars);
    const list = data.e ? "__goatcounterEvents" : "__goatcounterHits";
    (window[list] ||= []).push(data.p);
    (window.__goatcounterQueries ||= []).push(data.q);
  },
};`;

export async function stubGoatCounter(context: BrowserContext) {
  await context.route("https://gc.zgo.at/count.js", (route) =>
    route.fulfill({
      contentType: "application/javascript",
      body: goatcounterStub,
    }),
  );
}

// The page paths and event names the stub has been asked to count so far
export const goatcounterHits = (page: Page) =>
  page.evaluate(
    () =>
      (window as unknown as { __goatcounterHits?: string[] })
        .__goatcounterHits ?? [],
  );
export const goatcounterEvents = (page: Page) =>
  page.evaluate(
    () =>
      (window as unknown as { __goatcounterEvents?: string[] })
        .__goatcounterEvents ?? [],
  );

export const goatcounterQueries = (page: Page) =>
  page.evaluate(
    () =>
      (window as unknown as { __goatcounterQueries?: string[] })
        .__goatcounterQueries ?? [],
  );

export const test = base.extend({
  context: async ({ context }, use) => {
    await stubGoatCounter(context);
    await use(context);
  },
  page: async ({ page }, use) => {
    await use(waitsForHydration(page));
  },
});
