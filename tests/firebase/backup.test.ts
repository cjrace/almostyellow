import { randomUUID } from "node:crypto";
import { beforeEach, describe, expect, test, vi } from "vitest";
import { adminDb } from "@/firebase/admin";
import { COLLECTIONS, exportSnapshot } from "../../scripts/backup/snapshot.mts";
import { restoreSnapshot } from "../../scripts/backup/restore.mts";
import { assertEmulatorEnvironment } from "./guard";
import {
  cocktails,
  films,
  users,
  visitedCountries,
  whiskies,
} from "./fixtures";
import { resetAndSeed } from "./seed";

const { requireAuth } = vi.hoisted(() => ({ requireAuth: vi.fn() }));
vi.mock("@/auth", () => ({ requireAuth }));
const { startUnoGame, openUnoScoring, syncUnoEvents } =
  await import("@/services/uno");

const { projectId, firestoreHost } = assertEmulatorEnvironment();
const baseUrl = `http://${firestoreHost}`;

// Reads like the backup workflow: over REST with no credential, so the
// emulator applies the Security Rules
const backUp = () => exportSnapshot(baseUrl, projectId);

// An Uno game with a scored round, so there is an event and a lease too
async function playUno() {
  const state = await startUnoGame();
  const gameId = state.board.activeGameId ?? "";
  const lease = await openUnoScoring(gameId);
  await syncUnoEvents([
    {
      id: randomUUID(),
      gameId,
      leaseId: lease.id,
      player: "cam",
      delta: 1,
      createdAt: Date.now(),
      accountId: users.alice.uid,
    },
  ]);
  return gameId;
}

async function readAll() {
  const result: Record<string, Record<string, unknown>> = {};
  for (const name of COLLECTIONS) {
    const snapshot = await adminDb().collection(name).get();
    result[name] = Object.fromEntries(
      snapshot.docs.map((doc) => [doc.id, doc.data()]),
    );
  }
  return result;
}

async function clearFirestore() {
  const response = await fetch(
    `${baseUrl}/emulator/v1/projects/${projectId}/databases/(default)/documents`,
    { method: "DELETE" },
  );
  expect(response.ok).toBe(true);
}

beforeEach(async () => {
  requireAuth.mockResolvedValue({ uid: users.alice.uid });
  await resetAndSeed();
});

describe("The daily backup", () => {
  test("saves every public record with its ID and timestamps", async () => {
    const gameId = await playUno();
    const snapshot = await backUp();

    expect(Object.keys(snapshot.collections)).toEqual([...COLLECTIONS]);
    expect(Object.keys(snapshot.collections.whiskies)).toEqual(
      whiskies.map((whisky) => whisky.id).sort(),
    );
    expect(Object.keys(snapshot.collections.films)).toHaveLength(films.length);
    expect(Object.keys(snapshot.collections.cocktails)).toHaveLength(
      cocktails.length,
    );
    expect(Object.keys(snapshot.collections.uno)).toEqual(["scoreboard"]);
    expect(Object.keys(snapshot.collections.unoGames)).toEqual([gameId]);
    expect(Object.keys(snapshot.collections.visitedCountries)).toEqual(
      visitedCountries.map((country) => country.id).sort(),
    );

    const talisker = snapshot.collections.whiskies[whiskies[0].id];
    expect(talisker.notes).toBe(whiskies[0].notes);
    expect(talisker.createdAt).toEqual({
      __timestamp: "2024-11-24T12:00:00Z",
    });
  });

  test("leaves out Uno scoring events and leases", async () => {
    await playUno();
    const text = JSON.stringify(await backUp());

    expect(text).not.toContain(users.alice.uid);
    expect(text).not.toContain("leaseId");
  });

  test("restores into an empty database exactly as it was", async () => {
    await playUno();
    const before = await readAll();
    const snapshot = await backUp();

    await clearFirestore();
    await restoreSnapshot(adminDb(), snapshot);

    expect(await readAll()).toEqual(before);
  });

  test("refuses to save an empty whisky journal", async () => {
    await clearFirestore();
    await expect(backUp()).rejects.toThrow(/whisky journal came back empty/);
  });

  test("refuses to save without the Uno scoreboard and games", async () => {
    await expect(backUp()).rejects.toThrow(/Uno scoreboard is missing/);

    const gameId = await playUno();
    await adminDb().doc(`unoGames/${gameId}`).delete();
    await expect(backUp()).rejects.toThrow(/Uno history came back empty/);
  });
});
