[![Vercel Deploy](https://deploy-badge.vercel.app/vercel/almostyellow)](https://www.almostyellow.co.uk/)
[![Playwright tests](https://github.com/cjrace/almostyellow/actions/workflows/playwright.yml/badge.svg)](https://github.com/cjrace/almostyellow/actions/workflows/playwright.yml)
[![CodeQL](https://github.com/cjrace/almostyellow/actions/workflows/github-code-scanning/codeql/badge.svg)](https://github.com/cjrace/almostyellow/actions/workflows/github-code-scanning/codeql)
[![Code style: prettier](https://img.shields.io/badge/code_style-prettier-ff69b4.svg?style=flat)](https://github.com/prettier/prettier)

# Almost yellow

Our own personal site of games, cocktails and all the other good stuff.

## Getting Started

This project was bootstrapped with [Create Next App](https://nextjs.org/docs/api-reference/create-next-app), and uses [App Router](https://nextjs.org/docs/app). Package management is handled by [pnpm](https://pnpm.io/). Data and sign-in are handled by [Firebase](https://firebase.google.com/), and the site is hosted on [Vercel](https://vercel.com/). Main libraries used so far are:

Styling and components

- [Mantine](https://mantine.dev/)
- [Tabler icons](https://tabler-icons.io/)

Database

- [Cloud Firestore](https://firebase.google.com/docs/firestore)

Auth

- [Firebase Authentication](https://firebase.google.com/docs/auth)

### Run locally

Start by installing dependencies:

```bash
pnpm install
```

Then you'll need to setup an `.env` file with the Firebase credentials, following the example from `.env.example`.

You can run the development server (automatically opens a browser tab to preview the site):

```bash
pnpm dev
```

## Tests

[Prettier](https://prettier.io/) is used for code formatting, [ESLint](https://eslint.org/) for linting, [Vitest](https://vitest.dev/) for unit tests and [Playwright](https://playwright.dev/) for end to end tests. The Firebase features are tested against the local Firebase emulators.

To format all scripts, run linting checks, run the unit and emulator tests, compile a production build, and then run the end to end tests run:

```bash
pnpm test
```

None of the tests use production data. Both the end to end tests and the Firebase tests run against local emulators.

### What you need installed

Running `pnpm test` needs one thing on top of Node and pnpm:

- **Java 21 or later** for the Firestore emulator. Check with `java -version`. If it is missing, install it and then open a new terminal so it is picked up:

  ```bash
  winget install EclipseAdoptium.Temurin.21.JDK
  ```

  On Mac use `brew install --cask temurin@21`, and on Linux install `openjdk-21-jdk` with your package manager.

The tests use ports 3000 (the app), 8080 and 9099 (the emulators), plus 4400 and 4500 for the Firebase CLI. If any is busy, say another copy of the project is running them, the test scripts use the next free set instead (3010, 8090, 9109, 4410 and 4510, then 3020...) and say so. Only `pnpm emulators`, started by hand, always uses 8080 and 9099. `pnpm dev` likewise moves to the next free port.

### Running one set of tests

```bash
pnpm test:unit     # Unit tests, no Java needed
pnpm test:rules    # Firestore Security Rules only
pnpm test:firebase # All the Firebase emulator tests
pnpm test:e2e      # Build, then the Playwright tests against the emulators
```

See [tests/README.md](tests/README.md) for what each stage covers, how to read the output and how to write a test, and [AGENTS.md](AGENTS.md) for more on the test fixtures and Firebase safeguards.

### Pre-commit hooks

[Husky](https://typicode.github.io/husky) is used to manage pre-commit hooks, currently this is used to enforce [Prettier](https://prettier.io/) formatting on all code.

### Handy scripts

View other available commands, including for running linting, formatting (including how to check format without making changes), compiling and more using:

```bash
pnpm run
```

## Uno

See [Uno tracker](docs/uno.md) for scoring, offline storage, historic games and statistics.

## Quiz buzzer

See [Quiz buzzer](docs/buzzer.md) for rooms, guest identities, recovery and validation.

## Analytics

Page views are counted with hosted [GoatCounter](https://www.goatcounter.com/), using `src/components/goatcounter.tsx`. It sends one page view per navigation with the pathname alone, so query strings and fragments are never sent. GoatCounter's script would add the page's query string to each request itself, so `countWithoutQuery` in `src/components/analytics.ts` empties it first, and sends nothing if it cannot. The admin pages are not counted. The word counter gets a plain page view like any other page, and nothing else: no events, and its text and `?method=` setting stay out of the request. The only clicks recorded are those described below.

Custom events go through `trackEvent` in `src/components/analytics.ts`, which sends only names from its allowed list: fixed, lower-case, hyphenated and shaped `area:detail`, such as `game-start:uno`. Nothing variable goes into a name, so there are no room codes, player names, titles, chosen filter values or URLs. Events wait in a short queue if GoatCounter's script has not loaded yet, are dropped if it is blocked, and are never sent from the admin pages or the word counter. Like the page views, they send nothing unless the endpoint variable is set.
One event is sent when a game round starts, to answer which games get played. The name is `game-start:` and a fixed slug: `uno`, `boom-boom-pirate`, `suits`, `snakes-and-ladders`, `red-or-black`, `irish-bingo` or `cow-race`.

- Online Uno sends it when the host's start is accepted by the room, for "Start the round" and "Play again". A refused start sends nothing, and guests send nothing.
- Boom Boom Pirate, Snakes and Ladders and Cow race send it when "Start game", "Start game!" or "Start race" is pressed, and again for each race started after that ("Race again").
- Suits sends it for "Start game" and "Play again with same players".
- Red or Black and Irish Bingo have no start button, so the event is sent for the first card drawn from each deck, including the first card after "Shuffle new deck".
- The quiz buzzer sends `game-start:buzzer` once for each room made, from the host. Joining, buzzing and "Reset" send nothing.
- The Uno score tracker, including "Start new game", sends no events, as its scores are already saved.

Another kind says that a list's tools were used, to answer whether they are worth keeping. It names the page and the kind of tool, never which filter, the value chosen or what was typed. Filters, sorting and searching are each sent once for each page view, however often they are changed, and clearing one sends nothing. Every download counts.

| Page           | Events                                                             |
| -------------- | ------------------------------------------------------------------ |
| Whisky journal | `filter:whisky`, `sort:whisky`, `search:whisky`, `download:whisky` |
| Films          | `filter:films`, `sort:films`, `search:films`, `download:films`     |
| Cocktails      | `filter:cocktails`, `search:cocktails`                             |

Two more count a button each time it is used, to answer whether people use the decision maker and whether the confetti button is worth keeping:

- `decision:made`, when the decision maker gives its answer. The options and the choice are never sent.
- `confetti:throw`, when "Unleash confetti" is pressed. Confetti that a game or the decision maker sets off itself is not counted, nor is "Has someone won?" in Irish Bingo.

The last kind says that a link to another site was clicked. Every such link counts, whether clicked or middle-clicked, with no list to keep up to date: the event is `outbound:` with the hostname and path, so each link is counted apart, such as `outbound:github.com/cjrace/almostyellow`. Any leading `www.` or final slash is removed, and the query string and fragment are never used. These links are all written into the site: one built from anything a person types must not be added without changing this. Links on this site, `mailto:` and `tel:` links, and links to the same site with or without `www.` send nothing. The listener is in `goatcounter.tsx`, and like every event it sends nothing from the admin pages or the word counter.

GoatCounter's session handling counts a repeated event from the same visit only once. Every event is sent with its `no_session` option instead, so each game start, button press and link click counts, and filters, sorting and searching count once for every page view they are used in. Page views keep the session handling, so reloading a page is still one visit.

Set `NEXT_PUBLIC_GOATCOUNTER_ENDPOINT` (for example `https://<site-code>.goatcounter.com/count`) in Vercel for Production only. Without it, previews, local builds and the tests load nothing; the test environment sets a fake endpoint and stubs the script.

Keep individual pageview collection off in GoatCounter. Once a month, download the full aggregate JSON ZIP from the site's settings and save it in a private folder outside this repository, named by site and export date.

Vercel Analytics and Speed Insights have been removed, so GoatCounter is the only analytics on the site. Vercel's own Web Analytics and Speed Insights settings for the project can be turned off.

## Deployment

This site is deployed to the following places using [Vercel](https://vercel.com/), deploys are triggered from pushes to the `main` branch.

- https://www.almostyellow.co.uk/
- https://almostyellow.co.uk/ (redirects to www)
- https://almostyellow-nu.vercel.app/ (redirects to first link)
