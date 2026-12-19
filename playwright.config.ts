import { defineConfig, devices } from "@playwright/test";
/* Point at the Firebase emulators, never production */
import "./tests/test-env";
/* The app's port, which moves when the usual one is busy (scripts/ports.mts) */
import { BASE_URL } from "./tests/ports.mts";

/* Vitest has separate runners for unit and Firebase tests. */
const vitestTests = ["unit/**", "firebase/**"];
/* Only desktop Chrome runs these: Uno scoring changes one shared scoreboard,
   SEO and replayed server actions don't depend on the browser, and service
   workers can only be inspected in Chromium. Each project's testIgnore
   replaces the top-level one, hence vitestTests. */
const desktopOnly = [
  ...vitestTests,
  "**/admin/03_server_actions.spec.ts",
  "**/admin/07_uno.spec.ts",
  "**/public/06_seo.spec.ts",
  "**/public/06_uno_offline.spec.ts",
];
/* These don't depend on the size of the screen, so desktop Chrome covers
   Chromium and Mobile Safari covers WebKit. */
const onePerEngine = [
  "**/admin/01_login_redirect.spec.ts",
  "**/admin/02_auth_failures.spec.ts",
  "**/admin/04_chopinliszt_sync.spec.ts",
];

/**
 * See https://playwright.dev/docs/test-configuration.
 */
export default defineConfig({
  testDir: "./tests",
  testIgnore: vitestTests,
  /* Loads the synthetic users into the Firebase emulators */
  globalSetup: "./tests/global-setup.ts",
  /* Run tests in files in parallel */
  fullyParallel: true,
  /* Fail the build on CI if you accidentally left test.only in the source code. */
  forbidOnly: !!process.env.CI,
  /* Retry on all environments to reduce flakiness */
  retries: 3,
  /* Stop once 10 tests have failed every retry. That many at once means
     something broken, such as the server or emulators, and finishing the run
     would take an hour of timeouts. Flaky tests that pass on a retry don't
     count. Override with --max-failures=N. */
  maxFailures: 10,
  /* More than 4 browsers alongside the app and the Firebase emulators starves
     them, and tests time out at random. CI has fewer cores than that. */
  workers: process.env.CI ? 2 : 4,
  /* Never serve the report at the end of a run: it waits for Ctrl+C, which
     keeps the emulators running and blocks the next run.
     Open it with "pnpm exec playwright show-report". */
  reporter: [
    ["dot"],
    process.env.CI ? ["blob"] : ["html", { open: "never" }],
    ["./tests/reporters/summary.ts"],
  ],
  /* Extra slack on assertions; the default 5s races with App Router renders. */
  expect: {
    timeout: 10_000,
  },
  /* Shared settings for all the projects below. See https://playwright.dev/docs/api/class-testoptions. */
  use: {
    /* Base URL to use in actions like `await page.goto('/')`. */
    baseURL: `${BASE_URL}/`,

    /* Collect trace when retrying the failed test. See https://playwright.dev/docs/trace-viewer */
    trace: "on-first-retry",
  },

  /* Configure projects for major browsers */
  projects: [
    /* Test against different browsers we use */
    {
      name: "Mobile Chrome",
      use: {
        ...devices["Pixel 9"],
      },
      testIgnore: [...desktopOnly, ...onePerEngine],
      grepInvert: /@desktop|@no-android/,
    },
    {
      name: "Google Chrome",
      use: {
        ...devices["Desktop Chrome"],
        channel: "chrome",
        viewport: { width: 1280, height: 800 },
      },
      grepInvert: /@phone/,
    },
    /* Every browser on an iPhone uses WebKit, Chrome included */
    {
      name: "Mobile Safari",
      use: {
        ...devices["iPhone 17"],
      },
      testIgnore: desktopOnly,
      grepInvert: /@desktop/,
    },
  ],

  // Run local server before starting the tests. Never reuse one already
  // running, as a dev server would be pointing at the production database.
  webServer: {
    // Runs next start, hiding the error 03_server_actions causes on purpose
    command: "node scripts/serve-test.mts",
    url: `${BASE_URL}/`,
    reuseExistingServer: false,
  },
});
