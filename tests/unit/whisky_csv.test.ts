import { describe, expect, it } from "vitest";
import { toCsv } from "@/whiskyjournal/csv";

// Reads CSV back as a spreadsheet does
function parseCsv(csv: string): string[][] {
  const rows: string[][] = [[]];
  for (const [field, quoted, plain, end] of csv.matchAll(
    /(?:"((?:[^"]|"")*)"|([^",\n]*))(,|\n|$)/g,
  )) {
    rows[rows.length - 1].push(
      field.startsWith('"') ? quoted.replace(/""/g, '"') : plain,
    );
    if (end === "\n") rows.push([]);
    if (end === "") break;
  }
  return rows;
}

describe("the whisky journal CSV", () => {
  it.each([
    ["a hash", "Cask #4, batch #2"],
    ["quotes", 'The "Distillers" edition'],
    ["only a quote", '"'],
    ["commas", "Smoke, salt, pepper"],
    ["line breaks", "Nose: peat\nPalate: brine\r\nFinish: long"],
    ["everything at once", '#1, "the best",\nby far"'],
    ["nothing", ""],
  ])("keeps a value with %s intact", (_, value) => {
    const headers = ["Name", "Notes", "Rating"];
    const rows = [
      [value, value, "5"],
      ["Next", "row", "4"],
    ];
    expect(parseCsv(toCsv(headers, rows))).toEqual([headers, ...rows]);
  });

  it("quotes values but not headings", () => {
    expect(toCsv(["Name", "Age"], [['A "B"', "10"]])).toBe(
      'Name,Age\n"A ""B""","10"',
    );
  });
});
