// The one place custom GoatCounter events are defined and sent. Page views
// are sent by goatcounter.tsx; see the Analytics sections of the README and
// AGENTS.md for the rules every event follows.
//
// An event is a fixed name from the list below, with nothing variable in it:
// no user input, room codes, names, titles, IDs, chosen filter values or URLs.
// Names are lower-case, hyphenated and shaped area:detail.

declare global {
  interface Window {
    goatcounter?: {
      count: (vars: { path: string; title?: string; event?: boolean }) => void;
    };
  }
}

export const ALLOWED_EVENTS = [
  // A game round started
  "game-start:uno",
  "game-start:boom-boom-pirate",
  "game-start:suits",
  "game-start:snakes-and-ladders",
  "game-start:red-or-black",
  "game-start:irish-bingo",
  "game-start:cow-race",
  // A filter was set to a value. The type of filter only, never the value
  "filter:whisky-grain",
  "filter:whisky-distillery",
  "filter:whisky-rating",
  "filter:whisky-price",
  "filter:whisky-region",
  "filter:film-imdb",
  "filter:film-watched",
  "filter:film-jar",
  "filter:cocktail-spirit",
] as const;

export type AnalyticsEvent = (typeof ALLOWED_EVENTS)[number];

// Everything is counted except the admin pages.
export function isTrackedPath(pathname: string) {
  const path = pathname.replace(/\/$/, "");
  return path !== "/admin" && !path.startsWith("/admin/");
}

// Events are never sent from the admin pages or the word counter, whose page
// view is plain and carries nothing else.
function canSendEvents(pathname: string) {
  const path = pathname.replace(/\/$/, "");
  return (
    isTrackedPath(path) &&
    path !== "/tools/word-counter" &&
    !path.startsWith("/tools/word-counter/")
  );
}

// If GoatCounter's script is blocked or slow, events wait here and are sent
// when it loads. The cap stops the list growing for ever if it never does.
const MAX_QUEUED = 20;
let queued: AnalyticsEvent[] = [];
let sentThisView = new Set<AnalyticsEvent>();

function scriptReady() {
  return typeof window.goatcounter?.count === "function";
}

// Analytics must never get in the way, so any failure is ignored.
function send(name: AnalyticsEvent) {
  try {
    window.goatcounter?.count({ path: name, title: name, event: true });
  } catch {
    // A blocked or broken script is ignored
  }
}

export function trackEvent(name: AnalyticsEvent) {
  try {
    if (typeof window === "undefined") return;
    // Without the setting (previews, local builds, tests) nothing is sent
    if (!process.env.NEXT_PUBLIC_GOATCOUNTER_ENDPOINT) return;
    if (!(ALLOWED_EVENTS as readonly string[]).includes(name)) return;
    if (!canSendEvents(window.location.pathname)) return;
    if (scriptReady()) send(name);
    else if (queued.length < MAX_QUEUED) queued.push(name);
  } catch {
    // Never throw into the caller
  }
}

// For choices a person can repeat, such as a filter: sends the event once for
// each page view, however many times it is chosen.
export function trackEventOncePerView(name: AnalyticsEvent) {
  if (sentThisView.has(name)) return;
  sentThisView.add(name);
  trackEvent(name);
}

// Called by goatcounter.tsx when a new page view starts
export function resetPageViewEvents() {
  sentThisView = new Set();
}

// Called by goatcounter.tsx once the script has loaded and counted the page
export function flushQueuedEvents() {
  try {
    if (typeof window === "undefined" || !scriptReady()) return;
    const waiting = queued;
    queued = [];
    waiting.forEach(send);
  } catch {
    // Never throw into the caller
  }
}
