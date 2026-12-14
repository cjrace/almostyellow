import { continents, countries, type Continent } from "@/worldmap/countries";

// Who has been to which country, shared by the public map, the admin page and
// the server actions. Safe for the browser: the outlines are in shapes.ts.

export const travellers = ["cam", "laura"] as const;
export type Traveller = (typeof travellers)[number];

export const travellerNames: Record<Traveller, string> = {
  cam: "Cam",
  laura: "Laura",
};

export interface CountryVisits {
  code: string;
  cam: boolean;
  laura: boolean;
}

// What the map shows for a country
export type VisitStatus = "both" | "cam" | "laura" | "none";

// The map's filter: everyone together, or one person's countries
export const mapViews = ["combined", "cam", "laura"] as const;
export type MapView = (typeof mapViews)[number];

export function isMapView(value: unknown): value is MapView {
  return mapViews.includes(value as MapView);
}

const names = new Map(countries.map(({ code, name }) => [code, name]));
const continentsByCode = new Map(
  countries.map(({ code, continent }) => [code, continent]),
);

export function isCountryCode(code: unknown): code is string {
  return typeof code === "string" && names.has(code);
}

export function countryName(code: string): string {
  return names.get(code) ?? code;
}

export function statusOf(visits: {
  cam: boolean;
  laura: boolean;
}): VisitStatus {
  if (visits.cam && visits.laura) return "both";
  if (visits.cam) return "cam";
  if (visits.laura) return "laura";
  return "none";
}

// A country's status in one view. Looking at one person's countries, a
// country they shared counts as theirs and one they didn't as not visited.
export function statusInView(status: VisitStatus, view: MapView): VisitStatus {
  if (view === "combined" || status === "none") return status;
  return status === "both" || status === view ? view : "none";
}

// How a status reads, for the legend, the country details and the lists
export const statusLabels: Record<VisitStatus, string> = {
  both: "Both of us",
  cam: "Cam only",
  laura: "Laura only",
  none: "Not visited",
};

// Who has been to a country, in words, for the map's label and the list
export function whoHasBeen(status: VisitStatus): string {
  switch (status) {
    case "both":
      return "Cam and Laura have both been";
    case "cam":
      return "Cam has been";
    case "laura":
      return "Laura has been";
    case "none":
      return "neither of us has been yet";
  }
}

export function describeVisit(code: string, status: VisitStatus): string {
  return `${countryName(code)}: ${whoHasBeen(status)}`;
}

export function continentOf(code: string): Continent | undefined {
  return continentsByCode.get(code);
}

// Whether a country counts in a view: anyone's in the combined view, or one
// person's own
export function visitedInView(visit: CountryVisits, view: MapView): boolean {
  return view === "combined" ? visit.cam || visit.laura : visit[view];
}

// The headline numbers above the map
export function visitTotals(visits: CountryVisits[]) {
  const visited = visits.filter((visit) => visit.cam || visit.laura);
  return {
    countries: visited.length,
    cam: visited.filter((visit) => visit.cam).length,
    laura: visited.filter((visit) => visit.laura).length,
    both: visited.filter((visit) => visit.cam && visit.laura).length,
    continents: new Set(visited.map((visit) => continentOf(visit.code))).size,
    allContinents: continents.length,
  };
}
