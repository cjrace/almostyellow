import { createHash } from "node:crypto";
import {
  afterAll,
  afterEach,
  beforeEach,
  describe,
  expect,
  test,
  vi,
} from "vitest";
import { NextRequest } from "next/server";
import { CollectionReference } from "firebase-admin/firestore";
import { adminDb } from "@/firebase/admin";
import { shoppingItems } from "./fixtures";
import { resetAndSeed } from "./seed";

// The shopping list API can only add items. These check that against the
// emulator: nothing already on the list changes, and the reply never shows
// what is on it. Checks on the key and the request body are in
// tests/unit/shoppingapi.test.ts.

const { POST } = await import("@/app/api/shopping/route");
const { addShoppingItems, ShoppingApiError } =
  await import("@/services/shoppingapi");

const KEY = "firebase-test-key-0123456789abcdefghijk";
const OTHER_KEY = "firebase-test-key-kjihgfedcba9876543210";
const hash = (key: string) => createHash("sha256").update(key).digest("hex");
const previousKeys = process.env.SHOPPING_API_KEYS;
process.env.SHOPPING_API_KEYS = `test:${hash(KEY)},other:${hash(OTHER_KEY)}`;

afterAll(() => {
  process.env.SHOPPING_API_KEYS = previousKeys;
});

beforeEach(async () => {
  await resetAndSeed();
});

afterEach(() => {
  vi.restoreAllMocks();
});

function send(items: string[], key = KEY) {
  return POST(
    new NextRequest("http://localhost/api/shopping", {
      method: "POST",
      body: JSON.stringify({ items }),
      headers: {
        "content-type": "application/json",
        authorization: `Bearer ${key}`,
      },
    }),
  );
}

const collection = () => adminDb().collection("shoppingItems");

async function everything() {
  const snapshot = await collection().get();
  return new Map(snapshot.docs.map((doc) => [doc.id, doc.data()]));
}

interface StoredItem {
  text: string;
  checked: boolean;
  order: number;
  createdAt: unknown;
  updatedAt: unknown;
  updatedBy: string;
}

async function added() {
  const fixtureIds = new Set(shoppingItems.map(({ id }) => id));
  const snapshot = await collection().get();
  return snapshot.docs
    .filter((doc) => !fixtureIds.has(doc.id))
    .map((doc) => doc.data() as StoredItem)
    .sort((a, b) => a.order - b.order);
}

test("adds items with exactly the fields the Security Rules expect", async () => {
  const response = await send(["Bread", " Oat milk "]);
  expect(response.status).toBe(200);
  expect(await response.json()).toEqual({ ok: true, received: 2 });

  const items = await added();
  expect(items.map((item) => item.text)).toEqual(["Bread", "Oat milk"]);
  for (const item of items) {
    expect(Object.keys(item).sort()).toEqual([
      "checked",
      "createdAt",
      "order",
      "text",
      "updatedAt",
      "updatedBy",
    ]);
    expect(item.checked).toBe(false);
    expect(item.updatedBy).toBe("api:test");
    expect(item.createdAt).toEqual(item.updatedAt);
  }
  // At the bottom of the list, in the order sent
  const lastFixture = Math.max(...shoppingItems.map(({ order }) => order));
  expect(items[0].order).toBeGreaterThan(lastFixture);
  expect(items[1].order).toBeGreaterThan(items[0].order);
});

test("leaves everything already on the list exactly as it was", async () => {
  const before = await everything();
  await send(["Bread", "Limes", "Tonic water"]);
  const after = await everything();
  for (const [id, data] of before) expect(after.get(id)).toEqual(data);
});

describe("duplicates", () => {
  test("skips items already on the list and not yet ticked", async () => {
    // Limes is unticked in the fixtures
    await send(["  LIMES ", "Bread"]);
    expect((await added()).map((item) => item.text)).toEqual(["Bread"]);
  });

  test("adds items that are on the list but ticked", async () => {
    // Tonic water is ticked in the fixtures
    await send(["Tonic water"]);
    expect((await added()).map((item) => item.text)).toEqual(["Tonic water"]);
  });

  test("ignores items on the extra lists", async () => {
    // As the page writes an item on an extra list
    await collection().doc("on-extra-list").set({
      text: "Bread",
      checked: false,
      order: 1,
      listId: "hardware",
      createdAt: new Date(),
      updatedAt: new Date(),
      updatedBy: "someone",
    });
    await send(["Bread"]);
    const items = await added();
    expect(items.map((item) => item.text)).toEqual(["Bread", "Bread"]);
    // The new one is on the main list
    expect(items.filter((item) => !("listId" in item))).toHaveLength(1);
  });

  test("skips repeats within a request and when a request is retried", async () => {
    await send(["Bread", "bread", "Jam"]);
    await send(["Bread", "Jam"]);
    expect((await added()).map((item) => item.text)).toEqual(["Bread", "Jam"]);
  });

  test("gives the same reply whether or not anything was skipped", async () => {
    const fresh = await send(["Bread"]);
    const skipped = await send(["Limes"]);
    expect(skipped.status).toBe(fresh.status);
    expect(await skipped.json()).toEqual(await fresh.json());
  });
});

test("fails rather than overwrite an item if a new ID were ever taken", async () => {
  const before = await everything();
  const takenId = shoppingItems[0].id;
  // Called below with the collection as `this`
  // eslint-disable-next-line @typescript-eslint/unbound-method
  const original = CollectionReference.prototype.doc;
  vi.spyOn(CollectionReference.prototype, "doc").mockImplementation(function (
    this: CollectionReference,
    path?: string,
  ) {
    return original.call(this, path ?? takenId);
  });
  vi.spyOn(console, "error").mockImplementation(() => undefined);

  expect((await send(["Bread"])).status).toBe(503);
  vi.restoreAllMocks();
  expect(await everything()).toEqual(before);
});

// Called directly with the time, as faking the clock upsets the Firestore
// client. The route turns ShoppingApiError into a 429.
describe("limits", () => {
  const add = (label: string, texts: string[], now: number) =>
    addShoppingItems(label, texts, now);

  test("allows 10 requests a minute for each key", async () => {
    const now = Date.now();
    for (let i = 0; i < 10; i++) await add("test", [`Item ${String(i)}`], now);
    await expect(add("test", ["One too many"], now)).rejects.toBeInstanceOf(
      ShoppingApiError,
    );
    expect((await added()).map((item) => item.text)).not.toContain(
      "One too many",
    );

    // Another key has its own limit
    await add("other", ["Other key"], now);
    // And the next minute starts afresh
    await add("test", ["Next minute"], now + 61_000);
  });

  test("allows 100 items a day for each key", async () => {
    let now = Date.now();
    const twenty = (batch: number) =>
      Array.from(
        { length: 20 },
        (_, i) => `Item ${String(batch)}-${String(i)}`,
      );
    for (let batch = 0; batch < 5; batch++) {
      await add("test", twenty(batch), now);
      now += 61_000;
    }
    await expect(add("test", ["One too many"], now)).rejects.toBeInstanceOf(
      ShoppingApiError,
    );
    await add("other", ["Other key"], now);
    await add("test", ["Tomorrow"], now + 24 * 60 * 60 * 1000);
    expect(await added()).toHaveLength(102);
  });

  test("a refused request gives 429", async () => {
    const now = Date.now();
    for (let i = 0; i < 10; i++) await add("test", [`Item ${String(i)}`], now);
    expect((await send(["One too many"])).status).toBe(429);
  });
});
