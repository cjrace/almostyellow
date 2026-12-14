// Writes the world map used by /worldmap into src/worldmap. Run it again after
// changing the projection, the detail or the country names:
//
//   node scripts/generate-world-map.mts
//
// The outlines are Natural Earth's 1:50m countries (public domain), from the
// world-atlas package. They are simplified and drawn ahead of time, so the page
// needs no map library and works before any JavaScript loads.
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { createRequire } from "node:module";
import { geoEqualEarth, geoPath } from "d3-geo";
import { feature, merge } from "topojson-client";
import { presimplify, quantile, simplify } from "topojson-simplify";
import countryCodes from "i18n-iso-countries";
import { continents, countries as countryFacts } from "countries-list";
import type { Topology, GeometryCollection } from "topojson-specification";
import type { Feature, MultiPolygon, Polygon } from "geojson";

const require = createRequire(import.meta.url);
const outDir = join(import.meta.dirname, "..", "src", "worldmap");

// Map units across. The page scales the drawing to fit, so this only sets how
// finely the outlines are rounded, which matters when zoomed into Europe.
const WIDTH = 2000;
// Share of the outline points kept. Lower makes a smaller page and coarser
// coasts.
const DETAIL = 0.15;
// Countries smaller than this, in square map units, are too small to see or
// tap, so they also get a marker dot, shown once someone has been there
const MARKER_AREA = 40;

// Natural Earth shapes without an ISO 3166 code. Kosovo has the code most
// services use for it; the others are drawn as part of the country ISO 3166
// counts them in. The Siachen Glacier is disputed, so it is drawn as plain
// land that can't be picked.
const codeForUncoded: Record<string, string | null> = {
  Kosovo: "XK",
  "N. Cyprus": "CY",
  Somaliland: "SO",
  "Indian Ocean Ter.": "AU",
  "Siachen Glacier": null,
};

// Natural Earth shortens some names to fit printed maps
const nameOverrides: Record<string, string> = {
  AG: "Antigua and Barbuda",
  // Australia shares its code with its Ashmore and Cartier Islands
  AU: "Australia",
  AX: "Åland Islands",
  BA: "Bosnia and Herzegovina",
  BL: "Saint Barthélemy",
  CD: "Democratic Republic of the Congo",
  CF: "Central African Republic",
  CK: "Cook Islands",
  DO: "Dominican Republic",
  EH: "Western Sahara",
  FK: "Falkland Islands",
  FM: "Micronesia",
  FO: "Faroe Islands",
  GQ: "Equatorial Guinea",
  GS: "South Georgia and the South Sandwich Islands",
  HM: "Heard Island and McDonald Islands",
  IO: "British Indian Ocean Territory",
  KN: "Saint Kitts and Nevis",
  KY: "Cayman Islands",
  MF: "Saint Martin",
  MH: "Marshall Islands",
  MK: "North Macedonia",
  MP: "Northern Mariana Islands",
  PF: "French Polynesia",
  PM: "Saint Pierre and Miquelon",
  PN: "Pitcairn Islands",
  SB: "Solomon Islands",
  SS: "South Sudan",
  SZ: "Eswatini",
  TC: "Turks and Caicos Islands",
  TF: "French Southern Territories",
  US: "United States",
  VA: "Vatican City",
  VC: "Saint Vincent and the Grenadines",
  VG: "British Virgin Islands",
  VI: "US Virgin Islands",
  WF: "Wallis and Futuna",
  XK: "Kosovo",
};

interface CountryProperties {
  name: string;
}

const source = require("world-atlas/countries-50m.json") as Topology<{
  countries: GeometryCollection<CountryProperties>;
}>;
// Simplifying changes the topology in place, so work on a copy
const topology = presimplify(structuredClone(source));
const simplified = simplify(topology, quantile(topology, DETAIL));

function codeFor(id: string | number | undefined, name: string) {
  if (name in codeForUncoded) return codeForUncoded[name];
  if (id === undefined) throw new Error(`No code for ${name}`);
  const code = countryCodes.numericToAlpha2(String(id));
  if (!code) throw new Error(`No ISO code for ${name} (${String(id)})`);
  return code;
}

const projection = geoEqualEarth().fitWidth(WIDTH, { type: "Sphere" });
const path = geoPath(projection).digits(0);
const height = Math.round(path.bounds({ type: "Sphere" })[1][1]);

// d3 writes absolute points. Writing lines relative to the last point makes
// the numbers, and so the page, much smaller. Moves stay absolute, so "z"
// returning to the start of a ring never matters.
function compactPath(d: string | null): string {
  if (!d) return "";
  let out = "";
  let x = 0;
  let y = 0;
  for (const [, command, args] of d.matchAll(/([MLZ])([^MLZ]*)/g)) {
    if (command === "Z") {
      out += "z";
      continue;
    }
    const [nx, ny] = args.split(",").map(Number);
    if (command === "M") {
      out += `M${String(nx)} ${String(ny)}`;
    } else if (nx !== x || ny !== y) {
      out += `l${String(nx - x)} ${String(ny - y)}`;
    }
    x = nx;
    y = ny;
  }
  // Negative numbers need no separator before them
  return out.replace(/ -/g, "-");
}
const groups = new Map<
  string,
  typeof simplified.objects.countries.geometries
>();
const background: string[] = [];
const names = new Map<string, string>();

for (const geometry of simplified.objects.countries.geometries) {
  const name = geometry.properties?.name ?? "";
  const code = codeFor(geometry.id, name);
  if (code === null) {
    const shape = feature(simplified, geometry) as Feature;
    background.push(compactPath(path(shape)));
    continue;
  }
  if (!groups.has(code)) groups.set(code, []);
  groups.get(code)?.push(geometry);
  // Shapes drawn as part of another country don't name it, and the first
  // shape for a code is the main one
  if (!(name in codeForUncoded) && !names.has(code)) {
    names.set(code, nameOverrides[code] ?? name);
  }
}

names.set("XK", nameOverrides.XK);
for (const code of groups.keys()) {
  if (!names.has(code)) throw new Error(`No name for ${code}`);
}

interface Shape {
  code: string;
  d: string;
  marker?: [number, number];
}

const shapes: Shape[] = [];
for (const [code, geometries] of groups) {
  // Merging drops the borders between shapes of the same country
  const shape: Feature<Polygon | MultiPolygon> | MultiPolygon =
    geometries.length === 1
      ? (feature(simplified, geometries[0]) as Feature<Polygon | MultiPolygon>)
      : merge(simplified, geometries as never);
  const d = compactPath(path(shape));
  if (!d) throw new Error(`Nothing drawn for ${code}`);
  const entry: Shape = { code, d };
  if (path.area(shape) < MARKER_AREA) {
    const [cx, cy] = path.centroid(shape);
    entry.marker = [Math.round(cx), Math.round(cy)];
  }
  shapes.push(entry);
}
shapes.sort((a, b) => a.code.localeCompare(b.code));

// Continents come from the countries-list package. Where a country spans two,
// it follows that list (Turkey and the Caucasus in Asia, Cyprus in Europe),
// apart from these. Islands far from any continent go with the one their
// list gives, so the French Southern Territories are in Antarctica.
const continentOverrides: Record<string, keyof typeof continents> = {
  // Most of its people, and its capital, are in Europe
  RU: "EU",
};

function continentFor(code: string) {
  const key =
    continentOverrides[code] ??
    countryFacts[code as keyof typeof countryFacts]?.continent;
  if (!key) throw new Error(`No continent for ${code}`);
  return continents[key];
}

const countries = [...names]
  .map(([code, name]) => ({ code, name, continent: continentFor(code) }))
  .sort((a, b) => a.name.localeCompare(b.name, "en"));
const continentNames = Object.values(continents).sort((a, b) =>
  a.localeCompare(b, "en"),
);

// The part of the map each region button shows, as an SVG viewBox
function viewBoxFor(west: number, south: number, east: number, north: number) {
  const points: [number, number][] = [];
  for (let lon = west; lon <= east; lon += 1) {
    for (let lat = south; lat <= north; lat += 1) {
      const point = projection([lon, lat]);
      if (point) points.push(point);
    }
  }
  const xs = points.map(([x]) => x);
  const ys = points.map(([, y]) => y);
  const x = Math.floor(Math.min(...xs));
  const y = Math.floor(Math.min(...ys));
  return `${String(x)} ${String(y)} ${String(Math.ceil(Math.max(...xs)) - x)} ${String(Math.ceil(Math.max(...ys)) - y)}`;
}

// The world stops at 60° south, leaving out Antarctica, which takes a sixth of
// the height. The whole globe is kept for when someone has been there.
const regions = {
  world: viewBoxFor(-180, -60, 180, 90),
  globe: `0 0 ${String(WIDTH)} ${String(height)}`,
  africa: viewBoxFor(-26, -36, 58, 38),
  asia: viewBoxFor(26, -11, 146, 56),
  europe: viewBoxFor(-25, 34, 42, 71),
  northAmerica: viewBoxFor(-170, 7, -52, 75),
  oceania: viewBoxFor(112, -48, 180, 2),
  southAmerica: viewBoxFor(-82, -56, -34, 13),
};

const header = `// Written by scripts/generate-world-map.mts from Natural Earth's 1:50m
// countries (public domain). Don't edit it by hand: change the script and run
// it again.
`;

writeFileSync(
  join(outDir, "countries.ts"),
  `${header}
export const continents = ${JSON.stringify(continentNames, null, 2)} as const;

export type Continent = (typeof continents)[number];

// Every country on the map, by ISO 3166 alpha-2 code, in name order. Kosovo
// uses XK, the code most services use for it.
export const countries: readonly {
  code: string;
  name: string;
  continent: Continent;
}[] = ${JSON.stringify(countries, null, 2)};
`,
);

writeFileSync(
  join(outDir, "shapes.ts"),
  `${header}
// Map units are those of an Equal Earth projection ${String(WIDTH)} wide. Each
// country is one path; very small countries also have a marker point, to
// draw a dot people can see and tap.
export const regions = ${JSON.stringify(regions, null, 2)} as const;

export const sphere = ${JSON.stringify(compactPath(path({ type: "Sphere" })))};

// Land that belongs to no country on the map
export const background: readonly string[] = ${JSON.stringify(background)};

export const shapes: readonly {
  code: string;
  d: string;
  marker?: readonly [number, number];
}[] = ${JSON.stringify(shapes)};
`,
);

const size = readFileSync(join(outDir, "shapes.ts")).length;
console.log(
  `Wrote ${String(shapes.length)} countries (${String(shapes.filter((s) => s.marker).length)} with markers), ${String(Math.round(size / 1024))} KB of shapes`,
);
