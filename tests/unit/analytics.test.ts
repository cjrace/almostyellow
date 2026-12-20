import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

type Analytics = typeof import("../../src/components/analytics");

const ENDPOINT = "https://test.goatcounter.example/count";

// The module keeps a queue and a per-view list, so each test loads a fresh copy
async function load(): Promise<Analytics> {
  vi.resetModules();
  return import("../../src/components/analytics");
}

interface Vars {
  path: string;
  title?: string;
  event?: boolean;
}
const newCount = () => vi.fn<(vars: Vars) => void>();
const paths = (count: ReturnType<typeof newCount>) =>
  count.mock.calls.map(([vars]) => vars.path);

function fakeWindow(pathname: string, count?: (vars: Vars) => void) {
  vi.stubGlobal("window", {
    location: { pathname },
    goatcounter: count ? { count } : undefined,
  });
}

beforeEach(() => {
  vi.stubEnv("NEXT_PUBLIC_GOATCOUNTER_ENDPOINT", ENDPOINT);
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe("GoatCounter paths", () => {
  it.each([
    "/",
    "/tools",
    "/tools/word-counter",
    "/games/uno",
    "/administrators",
  ])("counts a page view of %s", async (pathname) => {
    const { isTrackedPath } = await load();
    expect(isTrackedPath(pathname)).toBe(true);
  });

  it.each(["/admin", "/admin/", "/admin/login", "/admin/films/add"])(
    "leaves out %s",
    async (pathname) => {
      const { isTrackedPath } = await load();
      expect(isTrackedPath(pathname)).toBe(false);
    },
  );
});

describe("The allowed events", () => {
  it("are lower-case, hyphenated, shaped area:detail and unique", async () => {
    const { ALLOWED_EVENTS } = await load();
    for (const name of ALLOWED_EVENTS) {
      expect(name).toMatch(/^[a-z]+(-[a-z]+)*:[a-z]+(-[a-z]+)*$/);
    }
    expect(new Set(ALLOWED_EVENTS).size).toBe(ALLOWED_EVENTS.length);
  });

  it("has nothing for the Uno score tracker or the quiz buzzer", async () => {
    const { ALLOWED_EVENTS } = await load();
    expect(
      ALLOWED_EVENTS.filter((name) => /tracker|buzzer/.test(name)),
    ).toEqual([]);
  });
});

describe("trackEvent", () => {
  it("sends the name as an event, with the name as its title", async () => {
    const count = newCount();
    fakeWindow("/games/uno", count);
    const { trackEvent } = await load();
    trackEvent("game-start:uno");
    expect(count).toHaveBeenCalledTimes(1);
    expect(count).toHaveBeenCalledWith({
      path: "game-start:uno",
      title: "game-start:uno",
      event: true,
    });
  });

  it("does nothing without the endpoint setting", async () => {
    vi.stubEnv("NEXT_PUBLIC_GOATCOUNTER_ENDPOINT", "");
    const count = newCount();
    fakeWindow("/games/uno", count);
    const { trackEvent, flushQueuedEvents } = await load();
    trackEvent("game-start:uno");
    flushQueuedEvents();
    expect(count).not.toHaveBeenCalled();
  });

  it("rejects names outside the allowed list", async () => {
    const count = newCount();
    fakeWindow("/games/uno", count);
    const { trackEvent, flushQueuedEvents } = await load();
    for (const name of [
      "game-start:room-ABCD",
      "filter:whisky-grain:islay",
      "/game-start:uno",
      "",
    ]) {
      trackEvent(name as never);
    }
    flushQueuedEvents();
    expect(count).not.toHaveBeenCalled();
  });

  it.each([
    "/admin",
    "/admin/films/add",
    "/tools/word-counter",
    "/tools/word-counter/",
  ])("sends nothing from %s", async (pathname) => {
    const count = newCount();
    fakeWindow(pathname, count);
    const { trackEvent } = await load();
    trackEvent("game-start:uno");
    expect(count).not.toHaveBeenCalled();
  });

  it("queues events until the script has loaded, then sends each once in order", async () => {
    fakeWindow("/games/uno");
    const { trackEvent, flushQueuedEvents } = await load();
    trackEvent("game-start:uno");
    trackEvent("game-start:suits");

    // Still waiting for the script, so flushing sends nothing
    flushQueuedEvents();

    const count = newCount();
    vi.stubGlobal("window", {
      location: { pathname: "/games/uno" },
      goatcounter: { count },
    });
    flushQueuedEvents();
    flushQueuedEvents();
    expect(paths(count)).toEqual(["game-start:uno", "game-start:suits"]);
  });

  it("stops queueing after 20 events if the script never loads", async () => {
    fakeWindow("/games/uno");
    const { trackEvent, flushQueuedEvents } = await load();
    for (let i = 0; i < 50; i++) trackEvent("game-start:uno");
    const count = newCount();
    vi.stubGlobal("window", {
      location: { pathname: "/games/uno" },
      goatcounter: { count },
    });
    flushQueuedEvents();
    expect(count).toHaveBeenCalledTimes(20);
  });

  it("ignores a script that throws", async () => {
    const count = vi.fn<(vars: Vars) => void>(() => {
      throw new Error("blocked");
    });
    fakeWindow("/games/uno", count);
    const { trackEvent, flushQueuedEvents } = await load();
    expect(() => {
      trackEvent("game-start:uno");
    }).not.toThrow();
    expect(count).toHaveBeenCalledTimes(1);
    expect(() => {
      flushQueuedEvents();
    }).not.toThrow();
  });

  it("does nothing outside a browser", async () => {
    const { trackEvent, flushQueuedEvents } = await load();
    expect(() => {
      trackEvent("game-start:uno");
    }).not.toThrow();
    expect(() => {
      flushQueuedEvents();
    }).not.toThrow();
  });
});

describe("trackEventOncePerView", () => {
  it("sends once however often it is called, and again after a new page view", async () => {
    const count = newCount();
    fakeWindow("/films", count);
    const { trackEventOncePerView, resetPageViewEvents } = await load();
    trackEventOncePerView("filter:film-jar");
    trackEventOncePerView("filter:film-jar");
    trackEventOncePerView("filter:film-watched");
    expect(paths(count)).toEqual(["filter:film-jar", "filter:film-watched"]);

    resetPageViewEvents();
    trackEventOncePerView("filter:film-jar");
    expect(count).toHaveBeenCalledTimes(3);
  });
});
