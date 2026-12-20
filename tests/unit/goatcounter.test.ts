import { describe, expect, it } from "vitest";
import { isTrackedPath } from "../../src/components/goatcounter";

describe("GoatCounter paths", () => {
  it.each([
    "/",
    "/tools",
    "/tools/word-counter",
    "/tools/word-counter/",
    "/games/uno",
    "/administrators",
  ])("counts %s", (pathname) => {
    expect(isTrackedPath(pathname)).toBe(true);
  });

  it.each(["/admin", "/admin/", "/admin/login", "/admin/films/add"])(
    "leaves out %s",
    (pathname) => {
      expect(isTrackedPath(pathname)).toBe(false);
    },
  );
});
