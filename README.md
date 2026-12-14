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

## Shopping list API

See [Shopping list API](docs/shoppingapi.md) for adding items to the shopping list from ChatGPT or other services.

## Deployment

This site is deployed to the following places using [Vercel](https://vercel.com/), deploys are triggered from pushes to the `main` branch.

- https://www.almostyellow.co.uk/
- https://almostyellow.co.uk/ (redirects to www)
- https://almostyellow-nu.vercel.app/ (redirects to first link)
