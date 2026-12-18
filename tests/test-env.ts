// Test values for every variable in .env.example, used by scripts/e2e.mts and
// playwright.config.ts. next build and next start also read .env, but only
// fill in variables that are not already set, so setting all of them here
// means nothing from .env or the shell is ever used in a test run.

// The Firebase emulators run as this project, see scripts/e2e.mts. Tests and
// the app both refuse to use the emulators with anything but a demo- project.
process.env.FIREBASE_PROJECT_ID = "demo-almostyellow";

// The Auth emulator accepts any API key
process.env.FIREBASE_API_KEY = "fake-api-key";
process.env.FIREBASE_AUTH_DOMAIN = "demo-almostyellow.firebaseapp.com";

// Empty rather than unset, so a real key in .env is not filled in. The
// emulators need no credentials, and tests/firebase/guard.ts refuses to run
// if this has a value.
process.env.FIREBASE_SERVICE_ACCOUNT_KEY = "";

// The hash of "test-only-shopping-key-not-for-production", so the shopping
// list API can be tried against the emulators. Never a real key.
process.env.SHOPPING_API_KEYS =
  "test:57a3466bb14d4d25517a4d07d8faa37e9836bb8f644053f37fe23582c8474b1b";

// The tests serve the site over http://localhost, so the build leaves out the
// header asking browsers to switch to HTTPS (next.config.ts). Without it,
// Safari loads nothing
process.env.SERVED_OVER_HTTP = "true";
