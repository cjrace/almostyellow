# Tests

`pnpm test` runs the five checks required before a change goes in, in order, and stops at the first one that fails. None of them touch the real website's data: the Firebase tests and the end-to-end tests run against local copies of Firebase (the emulators), filled with made-up records.

## What runs, and what each stage protects

| Stage               | What it catches                                                                                                                                                           | Where                                    | Run it on its own                                    |
| ------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------- | ---------------------------------------------------- |
| 1. Formatting       | Inconsistent layout. Prettier rewrites files to one style.                                                                                                                | Every file                               | `pnpm pretty` (or `pnpm pretty-check` to look)       |
| 2. Linting          | Mistakes that can be spotted without running anything, such as a promise nobody waits for, a hook used wrongly or an image without a text alternative. Warnings fail too. | Every file                               | `pnpm lint`                                          |
| 3. Unit tests       | Logic working on its own: the card deck, Uno scoring, sign-in checks, and that every protected server action asks for a session.                                          | `unit/`                                  | `pnpm test:unit`                                     |
| 4. Firebase tests   | Who can read and change which data (the Security Rules), and that the server actions save exactly what they should.                                                       | `firebase/`                              | `pnpm test:firebase` (rules only: `pnpm test:rules`) |
| 5. End-to-end tests | The site as people use it, clicking through real browsers: Chrome on a phone, Chrome on a desktop, and Safari on an iPhone.                                               | `public/`, `public-firestore/`, `admin/` | `pnpm test:e2e`                                      |

`pnpm test-only` runs the same checks without reformatting files or rebuilding the app, which is quicker when nothing outside the tests has changed.

The sitemap, SEO and accessibility checks share `src/discover-routes.ts`. It discovers App Router pages from source, so their route lists stay current. Accessibility tests scan every public page as it loads, plus selected interactive states, in Desktop Chrome in both colour schemes. Unit tests cover route groups, Windows paths, private folders, duplicates and unsupported public dynamic or parallel routes. The sitemap is generated at build time and omits modification dates unless real content dates are available.

Filled controls retain their original colours and white text/icons by design. `contrast-exceptions.ts` lists the exact accepted colour pairs; `axe.ts` limits these exceptions to filled buttons, action icons, badges and selected choices. Accepted findings appear as `approved-contrast-exception` annotations in the HTML report. Ordinary text, unapproved colour pairs and other accessibility rules still fail. A browser regression test verifies those boundaries. These accepted contrast gaps mean passing the scans does not establish WCAG AA conformance.

## Browser test fixtures

`playwright.ts` stubs GoatCounter's script for every test, including a second device from `openSecondDevice`. It records page paths in `window.__goatcounterHits` and event names in `window.__goatcounterEvents`. Like the real script, it adds the query string to what it sends, kept in `window.__goatcounterQueries`, so the tests can check it is emptied. `goatcounterHits`, `goatcounterEvents` and `goatcounterQueries` read them. The build only includes GoatCounter when `NEXT_PUBLIC_GOATCOUNTER_ENDPOINT` is set. `test-env.ts` sets a fake one for `pnpm test:e2e`, and the CI workflow sets the same in its build step, which runs `next build` itself. `unit/analytics.test.ts` checks the event helper: the allowed list and its naming, names outside the list, the endpoint setting, the admin and word counter exclusions, the queue before the script loads, a script that throws, once-per-view events, and that the list has nothing for the Uno tracker. `public/13_game_events.spec.ts` checks each game's start sends its one fixed name and nothing else, that a start made before the script loads is sent once it has, and that a blocked script leaves a game working. `public-firestore/05_filter_events.spec.ts` checks that filtering, sorting and searching the whisky journal, film list and cocktails each send one name for each page view, never which filter, the value chosen or the search, that clearing sends nothing, and that each download counts. `public/15_button_events.spec.ts` checks that each decision and each press of the confetti button counts, that confetti a page sets off itself does not, and that the options are never sent. `public/09_buzzer.spec.ts` checks that making a buzzer room sends one event and guests send none. `admin/10_uno_events.spec.ts` checks online Uno sends the event from the host's accepted start only, and nothing for a start the room refuses or from the guest. `public/14_link_events.spec.ts` checks that a click on an external link sends `outbound:<hostname><path>` and no page view, that an internal link sends nothing, and that the word counter sends nothing. `unit/analytics.test.ts` also covers `outboundEvent`: the hostname and path, with `www.`, any final slash, the query string and fragment removed, and no event for internal, `mailto:`, `tel:` or malformed links. `public/12_analytics.spec.ts` checks that a load counts once without its query string, each client-side navigation counts once, and the admin pages count nothing.

`confetti.ts` supplies a local replacement for the confetti script. It creates the same fixed credit badge only after activation, so the layout tests can check overlap, resizing and navigation without downloading the vendor's script. A permanent 40px bottom gap keeps controls above the badge, including in dialogs and drawers. Confetti tests cover representative scrolling pages and game layouts; the functional card-game journeys also check layout at the states where controls and alerts change, with that gap always present.

Instruction tests also load the game pages without JavaScript to check their rules are present but hidden. Dialog focus after hydration is checked in the mobile game journeys. Reduced-motion tests use the browser clock to check suspense and cancellation without waiting for real turns.

For a manual preview, `pnpm serve:test` uses the existing end-to-end runner to build the app, start the emulators, seed the fixtures and serve the site. Add `--no-build` to reuse an unchanged build. Stop it with Ctrl+C.

## What you need

- Node and pnpm, as for the rest of the project.
- Java 21 or later for the Firestore emulator (stages 4 and 5). The [main README](../README.md#what-you-need-installed) says how to install it.
- Ports 3000, 8080 and 9099 (plus 4400 and 4500) free, or the scripts use the next free set and say so. Stop a hand-started `pnpm emulators` first.

## Reading the output

Each stage starts with a heading such as `=== [3/5] Unit tests with Vitest ===`. Passing tests print a dot each; anything that fails prints its details. The end-to-end stage finishes with a count of passed, failed, skipped and flaky tests (flaky means it passed only after a retry), listing any that need a look by name. Playwright runs each test once locally. CI retries a failed test once and records a trace on that retry. The run stops after 10 failures because that usually means the server or emulators have stopped working. Flaky tests don't count towards the 10. To change the limit, pass `--max-failures=N` to `pnpm test:e2e`. The last line always says how the whole run went:

```
=== [Overall] All checks passed in 5m 27s ===
=== [Overall] Failed at 3/5 Unit tests with Vitest after 1m 12s ===
```

To see screenshots, traces and each step of an end-to-end test, open the report with `pnpm exec playwright show-report`.

## What's in this folder

| Path                                       | What it holds                                                                                                                                                         |
| ------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `unit/`                                    | Unit tests. Firestore and sign-in are replaced with stand-ins, so these need nothing else running.                                                                    |
| `firebase/`                                | Firebase emulator tests, plus the made-up records (`fixtures.ts`, `cocktails.ts`) and the code that loads them (`seed.ts`).                                           |
| `public/`                                  | End-to-end tests of pages anyone can use without Firebase, such as the games and the decision maker.                                                                  |
| `public-firestore/`                        | End-to-end tests of public pages that read from Firebase: the whisky journal, film list and cocktails.                                                                |
| `admin/`                                   | End-to-end tests of the signed-in admin area, including sign-in itself.                                                                                               |
| `reporters/`                               | The summary printed at the end of the end-to-end stage.                                                                                                               |
| `global-setup.ts`                          | Loads the made-up users and records into the emulators before the end-to-end tests start.                                                                             |
| `test-env.ts`                              | Points every test at the emulators.                                                                                                                                   |
| `playwright.ts`                            | Playwright for the end-to-end tests, with pages that wait for the site to be ready before a test types into them, and a second person's browser (`openSecondDevice`). |
| `admin/helpers.ts`                         | Signing in (`signIn`), and the login form on its own (`submitLogin`).                                                                                                 |
| `admin/chopinliszt.ts`, `admin/unoroom.ts` | Steps shared by the shopping list tests and by the online Uno tests.                                                                                                  |
| `firebase/admin.ts`                        | The emulator database (`database`), for tests that set up or check records directly.                                                                                  |
| `layout.ts`, `gameplay.ts`, `random.ts`    | Checks that a page or game fits, and repeatable random numbers for games.                                                                                             |

## Keeping real data safe

`firebase/guard.ts` refuses to run any Firebase test unless it is pointed at a local emulator with a `demo-` project and no real credentials are set. The end-to-end tests never reuse a server that is already running, because a dev server would be connected to the real database.

Admin end-to-end tests run at the same time and share one set of data, so a test that adds something gives it a unique name and only changes what it added.

## Writing a test

Write tests so that someone who has never seen the code can tell what a person can do, and what went wrong when one fails.

- **Group by who and where** with `test.describe`, for example `"A visitor on the decision maker"`.
- **Name the test after what that person sees or can do**, so the group and the name read as one sentence: _A visitor on the decision maker_ › _is asked for at least two options first_.
- **Split long journeys into steps** with `test.step`, phrased as Given (the starting point), When (what the person does) and Then (what they see). The steps show in the report, so a failure points at the stage that broke:

  ```ts
  await test.step("When they edit it, the change shows", async () => {
    // ...
  });
  ```

- **Use comments for why**, not for what the next line does.
- **Import `test` and `expect` from `../playwright`**, not `@playwright/test`. Its pages wait after `goto` and `reload` until React has taken over the page. Safari is slower to get there, and anything typed before then is wiped. A page you open yourself with `newPage()` needs `waitsForHydration(page)`, and a link to another page should be a Next.js `Link`, so it opens without a full page load. Chopin Liszt's admin button uses a native link so its pending-change warning can stop navigation.
- **Use `@phone` and `@desktop` tags** for layout-specific tests. Mobile Chrome uses Pixel 9 and Mobile Safari uses iPhone 17, with the supplied browser viewports. Desktop Chrome uses 1280×800; short-window game checks use 1366×650. Do not replay phone viewport cases in the desktop project or override phones with extra sizes, apart from `public/10_landscape.spec.ts`, which sets short, wide viewports in both phone projects, the sideways cow race in `public/11_cowrace.spec.ts`, and the Uno table's window size tests in `admin/09_unotable.spec.ts`, which Mobile Chrome leaves out (`@no-android`).
- **Landscape phones** are covered by `public/10_landscape.spec.ts`: iPhone 17 (874×402), Pixel 9 (960×448) and a small phone (667×320). The games that fill one screen must fit without scrolling, and public pages must not scroll sideways. The Decision Maker button must be in view, except on the small phone. Axe runs on the game screens at the small size in both colour schemes. The layouts use `@media (orientation: landscape) and (max-height: 500px)`.
- **Run each test only where it can find something new.** Both Chrome projects use the same engine, so a test that doesn't depend on the size of the screen or on touch can skip Mobile Chrome, and one that doesn't depend on the browser at all runs in desktop Chrome only. `playwright.config.ts` lists these files.
- **If a test can only run in some browsers**, leave it out of the others with `testIgnore` in `playwright.config.ts` rather than skipping it, so the summary only lists real skips.

Unit and Firebase tests describe the code rather than a person (`describe("signInAction")`), but their names still say what should happen, such as `"rejects an expired session"`.

### Test files share their imports

The Vitest configs set `isolate: false`, so test files that run in the same worker share imported modules instead of loading them again. That is much faster, but a module that keeps state (a cached Firebase app or Firestore instance, a channel, a list filled at import time) keeps it from one file to the next. `src/firebase/client.ts` and `src/uno/browser.ts` do this today, and no test imports them. The Admin SDK app in `src/firebase/admin.ts` is shared too, which is safe because every Firebase test uses the same demo project.

If you write a test that imports a module like that, or one that changes `process.env`, either put things back in an `afterEach` or set `isolate: true` in that Vitest config. A sign something is leaking is a test that fails only in the full run. To check, run `pnpm exec vitest run --sequence.shuffle` a few times, which mixes up the order of files and tests.

## Word and character counter

`unit/textcount.test.ts` checks the three counting methods, with and without spaces, including joined emoji, combining marks, non-Latin text and line endings. The information modal uses the same counting engine as the editor; the unit and browser tests both check its worked example.

`public/09_word_counter.spec.ts` checks navigation, selection, method changes, compatibility messaging and offline use. Privacy checks look for distinctive input in request URLs, headers, bodies, browser logs and browser storage, and verify that reloading clears the editor. The counter does not load Vercel Analytics or Speed Insights on a direct visit. GoatCounter counts a plain page view of `/tools/word-counter` and nothing else; `public/12_analytics.spec.ts` checks that typing in the editor and changing the method send no further hits. Send-time filters also exclude counter events when those scripts were loaded on another page. Browser tests exercise both filters after client navigation. Accessibility checks cover results and the information modal in both colour schemes.

## Quiz buzzer

`unit/buzzer.test.ts` checks room-code validation, timestamp ordering and sign-in error messages. `firebase/buzzer.test.ts` exercises room transactions, concurrent players, server-created room identities, HttpOnly cookie attributes and confirmation, guest limits, expiry cleanup and Security Rules. It checks immediate buzzing for new arrivals, once-per-question buzzing after rejoining, and reset races that reject old-round requests. `public/09_buzzer.spec.ts` runs separate host and guest browser contexts against synthetic users with public sign-ups blocked, checks create and join journeys, direct name entry from shared links, separate room cookies and refresh recovery, and covers blocked cookies. The slow two-browser journey is tagged `@no-android` so Mobile Chrome skips it; Mobile Safari and desktop Chrome run it. Players can buzz immediately after joining and after a host resets, without an opening step. It also checks that a host can create, restore and control a room when guest provisioning fails. See `docs/buzzer.md` for recovery and real-device performance checks.

`unit/unogame_announce.test.ts` and `unit/unogame_shuffle.test.ts` check the screen reader sentences and the server shuffle, and `unit/unogame_handsort.test.ts` checks the order of a sorted hand. `firebase/unoroom.test.ts` exercises the Uno room service against the emulator: lobby limits, command retries, hand privacy in the Security Rules, a won round and its seven-day result. `admin/09_unoplay.spec.ts` runs a host and a guest in separate browsers through create, join, start, a draw and a won round, with accessibility checks of every stage in both colour schemes. Like the buzzer journey it is tagged `@no-android`. `admin/09_unotable.spec.ts` checks the table at awkward sizes and states (two and ten players, long names, a large hand, catching Uno, the colour picker) at 320 and 640 pixels, on phones held sideways (the piles, buttons and hand stay on screen, and the room buttons fold into a menu), that the hand is sorted by colour and number (including after a draw), that the colour in play, your turn and Uno are marked, and with axe in both colour schemes. It writes real engine states from `unogame-preview.ts` into a real room with the Admin SDK, so the page and commands are the ones players use. See `docs/unogame.md`.

Desktop Chrome accessibility checks cover the landing page and instructions in both colour schemes, plus host and player results and the end-room confirmation in the browser journey. The instruction dialog also checks keyboard dismissal and focus return. A held buzz request checks that confirming and recorded labels stay inside the circular cap, including a narrow viewport and 200% zoom.

Windows WebKit reports stored cookies as `SameSite=None`, including cookies sent with `SameSite=Strict`, as covered by [Playwright's cookie tests](https://github.com/microsoft/playwright/blob/main/tests/library/browsercontext-cookies.spec.ts). The buzzer journey checks the emitted `SameSite=Strict` header on every browser and the stored `Strict` attribute on other platforms, including Linux CI. HttpOnly and path checks run on every browser.

## Backups

`firebase/backup.test.ts` reads the seeded emulator over REST with no credential, as the backup workflow does, and checks every public record is saved with its ID and timestamps, Uno events and leases are left out, an empty whisky journal or a missing Uno scoreboard or history is refused, and a restored snapshot matches the original exactly. `unit/backup_retention.test.ts` checks the file names, the 30 daily and 12 monthly limits, finding the newest snapshot, the safety checks, and the conversion of Firestore's REST values. See `docs/backups.md`.

## CI shards

GitHub Actions runs four browser shards in parallel, with two workers and separate Firebase emulators per shard. Each runner installs dependencies and builds the app. `PWTEST_SHARD_WEIGHTS` in `.github/workflows/playwright.yml` sets how many tests each shard gets, in proportion, so that they take about as long as each other. If one shard is regularly much slower than the rest, lower its number and raise a faster one's, using the times in the CI logs. It is an internal Playwright setting, so check it still works when upgrading: each shard's log says how many tests it ran. Playwright's blob reports are merged into one HTML report and summary; the overall browser check fails if a shard fails or its report is missing. Locally, `pnpm test` still runs the complete suite and writes the usual HTML report.
