import { describe, expect, it } from "vitest";
import { CountryVisitChange } from "@/firebase/records";
import { continents, countries } from "@/worldmap/countries";
import { background, regions, shapes, sphere } from "@/worldmap/shapes";
import {
  continentOf,
  countryName,
  describeVisit,
  isCountryCode,
  isMapView,
  statusInView,
  statusOf,
  linkedMark,
  visitedInView,
  withMark,
  visitTotals,
  whoHasBeen,
} from "@/worldmap/visits";

// The map data is written by scripts/generate-world-map.mts. These check the
// two files it writes still agree, and the helpers the pages share.

function parseViewBox(viewBox: string) {
  const [x, y, width, height] = viewBox.split(" ").map(Number);
  return { x, y, width, height };
}

describe("map data", () => {
  it("has one shape for each country, and one country for each shape", () => {
    const countryCodes = countries.map(({ code }) => code);
    const shapeCodes = shapes.map(({ code }) => code);
    expect(new Set(countryCodes).size).toBe(countryCodes.length);
    expect(new Set(shapeCodes).size).toBe(shapeCodes.length);
    expect([...shapeCodes].sort()).toEqual([...countryCodes].sort());
  });

  it("names every country by a two-letter code", () => {
    for (const { code, name } of countries) {
      expect(code).toMatch(/^[A-Z]{2}$/);
      expect(name.trim()).not.toBe("");
      // Natural Earth's shortened names, like "Bosnia and Herz.", are replaced
      expect(name).not.toMatch(/\./);
    }
  });

  it("puts every country in a continent", () => {
    const continentOf = (code: string) =>
      countries.find((country) => country.code === code)?.continent;
    for (const { continent } of countries) {
      expect(continents).toContain(continent);
    }
    expect(continentOf("RU")).toBe("Europe");
    expect(continentOf("TR")).toBe("Asia");
    expect(continentOf("XK")).toBe("Europe");
    expect(continentOf("GL")).toBe("North America");
    expect(continentOf("AQ")).toBe("Antarctica");
  });

  it("lists the countries in name order", () => {
    const names = countries.map(({ name }) => name);
    expect(names).toEqual([...names].sort((a, b) => a.localeCompare(b, "en")));
  });

  it("includes the smallest countries and places they disagree about", () => {
    for (const code of ["AD", "LI", "MC", "SM", "VA", "MT", "SG", "XK"]) {
      expect(isCountryCode(code)).toBe(true);
    }
  });

  it("gives very small countries a marker on the map", () => {
    const world = parseViewBox(regions.world);
    for (const code of ["AD", "LI", "MC", "SM", "VA"]) {
      const marker = shapes.find((shape) => shape.code === code)?.marker;
      expect(marker, code).toBeDefined();
      const [x, y] = marker ?? [-1, -1];
      expect(x).toBeGreaterThanOrEqual(0);
      expect(x).toBeLessThanOrEqual(world.width);
      expect(y).toBeGreaterThanOrEqual(0);
      expect(y).toBeLessThanOrEqual(world.height);
    }
  });

  it("draws every shape as an SVG path", () => {
    for (const d of [sphere, ...background, ...shapes.map((s) => s.d)]) {
      expect(d).toMatch(/^M[-\d]/);
      expect(d).toMatch(/^[MlzZ\d\s-]+$/);
    }
  });

  it("has regions inside the globe", () => {
    const world = parseViewBox(regions.globe);
    for (const viewBox of Object.values(regions)) {
      const region = parseViewBox(viewBox);
      expect(region.width).toBeGreaterThan(0);
      expect(region.height).toBeGreaterThan(0);
      expect(region.x).toBeGreaterThanOrEqual(0);
      expect(region.y).toBeGreaterThanOrEqual(0);
      expect(region.x + region.width).toBeLessThanOrEqual(world.width);
      expect(region.y + region.height).toBeLessThanOrEqual(world.height);
    }
  });
});

describe("visits", () => {
  it("works out who has been", () => {
    expect(statusOf({ cam: true, laura: true })).toBe("both");
    expect(statusOf({ cam: true, laura: false })).toBe("cam");
    expect(statusOf({ cam: false, laura: true })).toBe("laura");
    expect(statusOf({ cam: false, laura: false })).toBe("none");
  });

  it("counts a shared country as each person's in their own view", () => {
    expect(statusInView("both", "combined")).toBe("both");
    expect(statusInView("both", "cam")).toBe("cam");
    expect(statusInView("both", "laura")).toBe("laura");
    expect(statusInView("cam", "cam")).toBe("cam");
    expect(statusInView("cam", "laura")).toBe("none");
    expect(statusInView("laura", "cam")).toBe("none");
    expect(statusInView("none", "cam")).toBe("none");
  });

  it("describes a country in words", () => {
    expect(describeVisit("FR", "both")).toBe(
      "France: Cam and Laura have both been",
    );
    expect(describeVisit("PE", "cam")).toBe("Peru: Cam has been");
    expect(describeVisit("US", "cam", true)).toBe(
      "United States: Cam has been, and driven there",
    );
    expect(describeVisit("JP", "laura")).toBe("Japan: Laura has been");
    expect(describeVisit("DE", "none")).toBe(
      "Germany: neither of us has been yet",
    );
    expect(countryName("BA")).toBe("Bosnia and Herzegovina");
  });

  it("says who has been without the country's name, for the map's label", () => {
    expect(whoHasBeen("both")).toBe("Cam and Laura have both been");
    expect(whoHasBeen("none")).toBe("neither of us has been yet");
  });

  it("leaves Antarctica out of the world, but not the globe", () => {
    const world = parseViewBox(regions.world);
    const globe = parseViewBox(regions.globe);
    expect(world.width).toBe(globe.width);
    expect(world.height).toBeLessThan(globe.height * 0.95);
    // The southern tip of South America is still on the world
    expect(world.height).toBeGreaterThan(
      parseViewBox(regions.southAmerica).y +
        parseViewBox(regions.southAmerica).height -
        1,
    );
  });

  it("counts countries in one person's view, anyone's, or where Cam drove", () => {
    const shared = { code: "FR", cam: true, laura: true, camDrove: true };
    const cams = { code: "PE", cam: true, laura: false, camDrove: false };
    expect(visitedInView(shared, "combined")).toBe(true);
    expect(visitedInView(cams, "combined")).toBe(true);
    expect(visitedInView(cams, "cam")).toBe(true);
    expect(visitedInView(cams, "laura")).toBe(false);
    expect(visitedInView(shared, "laura")).toBe(true);
    expect(visitedInView(shared, "drove")).toBe(true);
    expect(visitedInView(cams, "drove")).toBe(false);
  });

  it("draws where Cam drove in his colour, and nothing else", () => {
    expect(statusInView("both", "drove", true)).toBe("cam");
    expect(statusInView("both", "drove")).toBe("none");
    expect(statusInView("laura", "drove")).toBe("none");
  });

  it("keeps driving and Cam's visit in step", () => {
    const none = { cam: false, laura: false, camDrove: false };
    // Driving somewhere means Cam has been
    expect(withMark(none, "camDrove", true)).toEqual({
      cam: true,
      laura: false,
      camDrove: true,
    });
    // Cam can't have driven where he hasn't been
    expect(
      withMark({ cam: true, laura: true, camDrove: true }, "cam", false),
    ).toEqual({ cam: false, laura: true, camDrove: false });
    // Other changes leave the rest alone
    expect(
      withMark({ cam: true, laura: false, camDrove: true }, "camDrove", false),
    ).toEqual({ cam: true, laura: false, camDrove: false });
    expect(
      withMark({ cam: true, laura: false, camDrove: true }, "laura", true),
    ).toEqual({ cam: true, laura: true, camDrove: true });
    expect(linkedMark("cam")).toBe("camDrove");
    expect(linkedMark("camDrove")).toBe("cam");
    expect(linkedMark("laura")).toBeNull();
  });

  it("says where Cam drove in words", () => {
    expect(describeVisit("FR", "both", true)).toBe(
      "France: Cam and Laura have both been, and Cam has driven there",
    );
    expect(describeVisit("PE", "cam")).toBe("Peru: Cam has been");
    expect(describeVisit("US", "cam", true)).toBe(
      "United States: Cam has been, and driven there",
    );
  });

  it("adds up the headline numbers", () => {
    expect(continentOf("FR")).toBe("Europe");
    expect(continentOf("ZZ")).toBeUndefined();
    expect(
      visitTotals([
        { code: "FR", cam: true, laura: true, camDrove: false },
        { code: "IT", cam: true, laura: false, camDrove: false },
        { code: "JP", cam: false, laura: true, camDrove: false },
        { code: "PE", cam: true, laura: false, camDrove: false },
        // A record left with nobody ticked doesn't count
        { code: "BR", cam: false, laura: false, camDrove: false },
      ]),
    ).toEqual({
      countries: 4,
      cam: 3,
      laura: 2,
      both: 1,
      continents: 3,
      allContinents: 7,
    });
  });

  it("only accepts the map's views", () => {
    expect(isMapView("combined")).toBe(true);
    expect(isMapView("cam")).toBe(true);
    expect(isMapView("laura")).toBe(true);
    expect(isMapView("both")).toBe(false);
    expect(isMapView(["cam"])).toBe(false);
    expect(isMapView(undefined)).toBe(false);
  });

  it("checks changes before they reach Firestore", () => {
    expect(
      CountryVisitChange.safeParse({
        code: "FR",
        mark: "camDrove",
        value: true,
      }).success,
    ).toBe(true);
    for (const change of [
      { code: "ZZ", mark: "cam", value: true },
      { code: "fr", mark: "cam", value: true },
      { code: "FR/x", mark: "cam", value: true },
      { code: "FR", mark: "bob", value: true },
      { code: "FR", mark: "lauraDrove", value: true },
      { code: "FR", mark: "cam", value: "yes" },
    ]) {
      expect(CountryVisitChange.safeParse(change).success).toBe(false);
    }
  });
});
