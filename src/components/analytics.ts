// The one place custom GoatCounter events are defined and sent. Page views
// are sent by goatcounter.tsx; see the Analytics sections of the README and
// AGENTS.md for the rules every event follows.
//
// An event is a fixed name from the list below, with nothing variable in it:
// no user input, room codes, names, titles, IDs, chosen filter values or URLs.
// The one exception is outbound:<link>, for links the site itself contains.
// Names are lower-case, hyphenated and shaped area:detail.

interface CountVars {
  path: string;
  title?: string;
  event?: boolean;
  no_session?: boolean;
}

declare global {
  interface Window {
    goatcounter?: {
      count?: (vars: CountVars) => void;
      // Builds what count() sends
      get_data?: (vars: CountVars) => object;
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
  // A quiz buzzer room was made
  "game-start:buzzer",
  // The decision maker was asked to choose. Never the options or the choice
  "decision:made",
  // The confetti button was pressed
  "confetti:throw",
  // Any filter, sort or search on a list was used. Never which filter, the
  // value chosen or what was typed
  "filter:whisky",
  "filter:films",
  "filter:cocktails",
  "sort:whisky",
  "sort:films",
  "search:whisky",
  "search:films",
  "search:cocktails",
  // A list's CSV was downloaded
  "download:whisky",
  "download:films",
] as const;

// A click on a link to another site: outbound:<hostname><path>, such as
// outbound:github.com/cjrace/almostyellow, so each link is counted apart. It
// has no leading www. or final slash, and nothing from the query or fragment.
// Every such link is written into the site, so none holds anything private.
export type OutboundEvent = `outbound:${string}`;
export type AnalyticsEvent = (typeof ALLOWED_EVENTS)[number] | OutboundEvent;

const HOSTNAME = /^[a-z0-9]([a-z0-9.-]{0,251}[a-z0-9])?$/;
const PATH = /^(\/[\w.~%!$&'()*+,;=:@/-]{1,200})?$/;

function isOutbound(name: string) {
  if (!name.startsWith("outbound:")) return false;
  const [host] = name.slice(9).split("/", 1);
  return HOSTNAME.test(host) && PATH.test(name.slice(9 + host.length));
}

function isAllowed(name: string) {
  if ((ALLOWED_EVENTS as readonly string[]).includes(name)) return true;
  return isOutbound(name);
}

// The event for a link that leaves this site, or null for any other link
export function outboundEvent(
  href: string,
  currentHostname: string,
): OutboundEvent | null {
  try {
    const url = new URL(href, `https://${currentHostname}`);
    if (url.protocol !== "http:" && url.protocol !== "https:") return null;
    const host = url.hostname.toLowerCase().replace(/^www\./, "");
    if (host === currentHostname.toLowerCase().replace(/^www\./, "")) {
      return null;
    }
    if (!HOSTNAME.test(host)) return null;
    const name: OutboundEvent = `outbound:${host}${url.pathname.replace(/\/+$/, "")}`;
    // A link with an odd path still counts, by its hostname
    return isOutbound(name) ? name : `outbound:${host}`;
  } catch {
    return null;
  }
}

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

// count.js adds the page's query string to every request, as q, and that can
// hold a room code. get_data is wrapped to empty it, and count.js leaves out
// empty values.
const withoutQuery = new WeakSet<object>();

// Counts with GoatCounter, without the query string. Every page view and event
// goes through here. Returns false if nothing was counted: the script has not
// loaded, has no get_data to wrap, or threw. Analytics must never get in the
// way, so it does not throw.
export function countWithoutQuery(vars: CountVars) {
  try {
    const counter = window.goatcounter;
    const getData = counter?.get_data;
    if (!counter?.count || !getData) return false;
    if (!withoutQuery.has(getData)) {
      const wrapped = (v: CountVars) => ({ ...getData(v), q: "" });
      withoutQuery.add(wrapped);
      counter.get_data = wrapped;
    }
    counter.count(vars);
    return true;
  } catch {
    // A blocked or broken script is ignored
    return false;
  }
}

function scriptReady() {
  return !!window.goatcounter?.count;
}

// GoatCounter counts a repeat from the same visit only once, unless told to
// skip sessions, so every event asks for that.
function send(name: AnalyticsEvent) {
  countWithoutQuery({
    path: name,
    title: name,
    event: true,
    no_session: true,
  });
}

export function trackEvent(name: AnalyticsEvent) {
  try {
    if (typeof window === "undefined") return;
    // Without the setting (previews, local builds, tests) nothing is sent
    if (!process.env.NEXT_PUBLIC_GOATCOUNTER_ENDPOINT) return;
    if (!isAllowed(name)) return;
    if (!canSendEvents(window.location.pathname)) return;
    if (scriptReady()) send(name);
    else if (queued.length < MAX_QUEUED) queued.push(name);
  } catch {
    // Never throw into the caller
  }
}

// For choices a person can repeat, such as a filter or typing a search: sends
// the event once for each page view, however many times it is chosen.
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
