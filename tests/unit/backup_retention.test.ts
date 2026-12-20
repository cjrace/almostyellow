import { describe, expect, test } from "vitest";
import {
  KEEP_DAILY,
  KEEP_MONTHLY,
  filesToPrune,
  fromRest,
  missingRecords,
  newestSnapshot,
  snapshotPaths,
} from "../../scripts/backup/snapshot.mts";

describe("Backup file names", () => {
  test("name the daily and monthly files after the UTC date", () => {
    expect(snapshotPaths(new Date("2026-12-31T23:59:00Z"))).toEqual({
      daily: "daily/2026-12-31.json",
      monthly: "monthly/2026-12.json",
      yearly: "yearly/2026.json",
    });
  });
});

describe("Backup retention", () => {
  const days = (count: number, from: Date) =>
    Array.from({ length: count }, (_, i) =>
      snapshotPaths(new Date(from.getTime() + i * 86_400_000)).daily.slice(6),
    );

  test("keeps the newest 30 daily files across a year end", () => {
    const names = days(40, new Date("2026-12-10T03:17:00Z"));
    const pruned = filesToPrune(names, KEEP_DAILY);

    expect(pruned).toHaveLength(10);
    expect(pruned).toContain("2026-12-10.json");
    expect(pruned).toContain("2026-12-19.json");
    expect(pruned).not.toContain("2026-12-20.json");
    expect(pruned).not.toContain("2027-01-18.json");
  });

  test("keeps the newest 12 monthly files", () => {
    const names = [
      "2025-11.json",
      "2025-12.json",
      ...Array.from(
        { length: 12 },
        (_, i) => `2026-${String(i + 1).padStart(2, "0")}.json`,
      ),
    ];
    expect(filesToPrune(names, KEEP_MONTHLY)).toEqual([
      "2025-12.json",
      "2025-11.json",
    ]);
  });

  test("never prunes yearly files", () => {
    const names = Array.from(
      { length: 50 },
      (_, i) => `${String(2026 + i)}.json`,
    );
    expect(filesToPrune(names, Infinity)).toEqual([]);
  });

  test("finds the newest snapshot, if there is one", () => {
    expect(
      newestSnapshot(["2026-12-01.json", "README.md", "2026-12-19.json"]),
    ).toBe("2026-12-19.json");
    expect(newestSnapshot(["README.md"])).toBeUndefined();
  });

  test("ignores files that are not snapshots", () => {
    expect(filesToPrune(["README.md", "2026-12-20.json"], 0)).toEqual([
      "2026-12-20.json",
    ]);
  });
});

describe("Converting Firestore's REST values", () => {
  test("gives plain JSON and keeps timestamps exactly", () => {
    expect(
      fromRest({
        mapValue: {
          fields: {
            b: { integerValue: "12" },
            a: { doubleValue: 45.8 },
            when: { timestampValue: "2026-12-20T03:17:00.123456Z" },
            list: {
              arrayValue: {
                values: [{ stringValue: "Gin" }, { booleanValue: false }],
              },
            },
            empty: { arrayValue: {} },
            none: { nullValue: null },
          },
        },
      }),
    ).toEqual({
      a: 45.8,
      b: 12,
      empty: [],
      list: ["Gin", false],
      none: null,
      when: { __timestamp: "2026-12-20T03:17:00.123456Z" },
    });
  });

  test("refuses a value type it cannot save", () => {
    expect(() => fromRest({ geoPointValue: {} } as never)).toThrow(
      /Unsupported Firestore value: geoPointValue/,
    );
  });
});

describe("Backup safety checks", () => {
  const full = {
    whiskies: { w: {} },
    uno: { scoreboard: {} },
    unoGames: { g: {} },
  };

  test("pass when the whiskies, scoreboard and games are all there", () => {
    expect(missingRecords(full)).toBeUndefined();
  });

  test("name what is missing", () => {
    expect(missingRecords({ ...full, whiskies: {} })).toMatch(/whisky/);
    expect(missingRecords({ ...full, uno: {} })).toMatch(/scoreboard/);
    expect(missingRecords({ ...full, unoGames: {} })).toMatch(/Uno history/);
  });
});
