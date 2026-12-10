import { describe, expect, it } from "vitest";
import { matchesSuggestion, uniqueSorted } from "@/whiskyjournal/suggestions";

describe("uniqueSorted", () => {
  it("trims, drops blanks and repeats, and sorts", () => {
    expect(
      uniqueSorted(["Talisker", " Ardbeg", "Talisker ", "", "  ", "ardmore"]),
    ).toEqual(["Ardbeg", "ardmore", "Talisker"]);
  });
});

describe("matchesSuggestion", () => {
  const islay = "Scotland - Islay";

  it("ignores case and punctuation", () => {
    expect(matchesSuggestion(islay, "scotland: islay")).toBe(true);
    expect(matchesSuggestion(islay, "SCOTLAND-ISLAY")).toBe(true);
  });

  it("matches the start of any word, in any order", () => {
    expect(matchesSuggestion(islay, "isl")).toBe(true);
    expect(matchesSuggestion(islay, "islay scot")).toBe(true);
  });

  it("shows everything before anything is typed", () => {
    expect(matchesSuggestion(islay, "")).toBe(true);
    expect(matchesSuggestion(islay, " - ")).toBe(true);
  });

  it("needs every typed word to match", () => {
    expect(matchesSuggestion(islay, "scotland speyside")).toBe(false);
    expect(matchesSuggestion(islay, "land")).toBe(false);
  });

  it("handles accents", () => {
    expect(matchesSuggestion("Domaine Pellehaut - Côtes", "côt")).toBe(true);
  });
});
