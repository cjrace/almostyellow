import { countries } from "@/worldmap/countries";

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

export function describeVisit(code: string, status: VisitStatus): string {
  const name = countryName(code);
  switch (status) {
    case "both":
      return `${name}: Cam and Laura have both been`;
    case "cam":
      return `${name}: Cam has been`;
    case "laura":
      return `${name}: Laura has been`;
    case "none":
      return `${name}: neither of us has been yet`;
  }
}
