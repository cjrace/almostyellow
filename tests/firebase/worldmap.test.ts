import { beforeEach, describe, expect, test, vi } from "vitest";
import { adminDb } from "@/firebase/admin";
import { isCountryCode } from "@/worldmap/visits";
import { users, visitedCountries } from "./fixtures";
import { resetAndSeed } from "./seed";

// The world map's server actions are the only way to change who has been
// where, as the Security Rules refuse every browser write. The session check
// itself is covered in tests/unit/services_auth.test.ts.

vi.mock("@/auth", () => ({
  requireAuth: () => Promise.resolve({ uid: users.alice.uid }),
}));

vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));

const { readVisitedCountries, setCountryVisited } =
  await import("@/services/worldmap");

beforeEach(async () => {
  await resetAndSeed();
});

const collection = () => adminDb().collection("visitedCountries");

async function stored(code: string) {
  const snapshot = await collection().doc(code).get();
  return snapshot.exists ? snapshot.data() : undefined;
}

test("the fixtures only use countries on the map", () => {
  for (const { id } of visitedCountries) expect(isCountryCode(id)).toBe(true);
});

describe("reading", () => {
  test("reads who has been to each country", async () => {
    const visits = await readVisitedCountries();
    expect(visits.sort((a, b) => a.code.localeCompare(b.code))).toEqual(
      visitedCountries
        .map(({ id, cam, laura, camDrove }) => ({
          code: id,
          cam,
          laura,
          camDrove,
        }))
        .sort((a, b) => a.code.localeCompare(b.code)),
    );
  });

  test("reads countries saved before driving was kept as not driven", async () => {
    await collection().doc("DE").set({ cam: true, laura: false });
    const germany = (await readVisitedCountries()).find(
      (visit) => visit.code === "DE",
    );
    expect(germany).toEqual({
      code: "DE",
      cam: true,
      laura: false,
      camDrove: false,
    });
  });

  test("leaves out documents that aren't countries on the map or have nobody", async () => {
    await collection().doc("ZZ").set({ cam: true, laura: true });
    await collection().doc("DE").set({ cam: false, laura: false });
    await collection().doc("ES").set({ cam: "yes" });

    const codes = (await readVisitedCountries()).map((visit) => visit.code);
    expect(codes).not.toContain("ZZ");
    expect(codes).not.toContain("DE");
    expect(codes).not.toContain("ES");
    expect(codes).toHaveLength(visitedCountries.length);
  });
});

describe("changing", () => {
  test("adds a country for one person", async () => {
    await expect(setCountryVisited("DE", "laura", true)).resolves.toEqual({
      code: "DE",
      cam: false,
      laura: true,
      camDrove: false,
    });

    const data = await stored("DE");
    expect(data).toMatchObject({ cam: false, laura: true, camDrove: false });
    expect(data?.updatedAt).toBeDefined();
    expect(Object.keys(data ?? {}).sort()).toEqual([
      "cam",
      "camDrove",
      "laura",
      "updatedAt",
    ]);
  });

  test("adding the other person keeps the first", async () => {
    // Cam has been to San Marino in the fixtures
    await setCountryVisited("SM", "laura", true);
    expect(await stored("SM")).toMatchObject({ cam: true, laura: true });
  });

  test("removing one person keeps the other", async () => {
    await setCountryVisited("GB", "cam", false);
    expect(await stored("GB")).toMatchObject({ cam: false, laura: true });
  });

  test("removing the last person removes the country", async () => {
    await expect(setCountryVisited("PE", "cam", false)).resolves.toEqual({
      code: "PE",
      cam: false,
      laura: false,
      camDrove: false,
    });
    expect(await stored("PE")).toBeUndefined();
  });

  test("changes to different people at once are all kept", async () => {
    await Promise.all([
      setCountryVisited("NO", "cam", true),
      setCountryVisited("NO", "laura", true),
    ]);
    expect(await stored("NO")).toMatchObject({ cam: true, laura: true });
  });

  test("driving somewhere marks Cam as having been", async () => {
    await expect(setCountryVisited("DE", "camDrove", true)).resolves.toEqual({
      code: "DE",
      cam: true,
      laura: false,
      camDrove: true,
    });
    expect(await stored("DE")).toMatchObject({ cam: true, camDrove: true });
  });

  test("unticking driving keeps Cam's visit", async () => {
    // Cam has driven in the United States in the fixtures
    await setCountryVisited("US", "camDrove", false);
    expect(await stored("US")).toMatchObject({ cam: true, camDrove: false });
  });

  test("unticking Cam unticks his driving, and keeps Laura's visit", async () => {
    // Both have been to France, and Cam has driven there
    await setCountryVisited("FR", "cam", false);
    expect(await stored("FR")).toMatchObject({
      cam: false,
      laura: true,
      camDrove: false,
    });
  });

  test("unticking Cam where only he had been removes the country", async () => {
    await setCountryVisited("US", "cam", false);
    expect(await stored("US")).toBeUndefined();
  });

  test.each([
    ["an unknown code", "ZZ", "cam"],
    ["a lower-case code", "de", "cam"],
    ["a path", "GB/x/y", "cam"],
    ["an unknown person", "DE", "bob"],
    ["driving for Laura", "DE", "lauraDrove"],
  ])("refuses %s and writes nothing", async (_, code, mark) => {
    await expect(
      setCountryVisited(code, mark as "cam", true),
    ).rejects.toThrow();
    const snapshot = await collection().get();
    expect(snapshot.size).toBe(visitedCountries.length);
  });
});
