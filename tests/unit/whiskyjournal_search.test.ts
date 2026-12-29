import { describe, expect, it } from "vitest";
import { matchesSearch } from "@/whiskyjournal/search";

const whisky = { name: "Black Label", distillery: "Johnnie Walker" };

describe("matchesSearch", () => {
  it("matches the name, ignoring case", () => {
    expect(matchesSearch(whisky, "black")).toBe(true);
  });

  it("matches the distillery when the name does not contain the text", () => {
    expect(matchesSearch(whisky, "WALKER")).toBe(true);
  });

  it("matches everything when the search is empty", () => {
    expect(matchesSearch(whisky, "")).toBe(true);
  });

  it("does not match text found in neither", () => {
    expect(matchesSearch(whisky, "talisker")).toBe(false);
  });
});
