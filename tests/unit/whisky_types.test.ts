import { describe, expect, it } from "vitest";
import {
  describeWhiskyType,
  validateWhiskyType,
  whiskyTypeLabels,
  whiskyTypes,
} from "@/whiskyjournal/whiskytypes";

// Written out, as these strings are what is stored against each whisky
const labels = [
  "Single malt",
  "Single grain",
  "Single pot still",
  "Blended malt",
  "Blended grain",
  "Blend",
  "Bourbon",
  "Rye",
  "Corn",
  "Tennessee whiskey",
];

describe("whisky types", () => {
  it("are the ten types, once each, in order", () => {
    expect(whiskyTypeLabels).toEqual(labels);
    expect(new Set(whiskyTypeLabels).size).toBe(labels.length);
  });

  it.each(whiskyTypes)("$label has a definition and is valid", (type) => {
    expect(type.description.trim()).not.toBe("");
    expect(describeWhiskyType(type.label)).toBe(type.description);
    expect(validateWhiskyType(type.label)).toBeNull();
  });

  it.each(["", null, "Malt", "single malt", "Poitín"])(
    "rejects %j, with no definition",
    (value) => {
      expect(describeWhiskyType(value)).toBeUndefined();
      expect(validateWhiskyType(value)).toBe("Select a valid whisky type.");
    },
  );
});
