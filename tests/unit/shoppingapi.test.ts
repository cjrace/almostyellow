import { createHash } from "node:crypto";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { NextRequest } from "next/server";

// The shopping list API's checks on who is calling and what they send. Each
// refusal must happen before Firestore is touched. Writing to Firestore is
// covered in tests/firebase/shoppingapi.test.ts.

const { runTransaction } = vi.hoisted(() => ({ runTransaction: vi.fn() }));

vi.mock("server-only", () => ({}));
vi.mock("@/firebase/admin", () => ({
  adminDb: () => ({
    runTransaction,
    collection: () => ({
      where: () => ({ select: () => ({}) }),
      orderBy: () => ({ select: () => ({}) }),
    }),
    doc: () => ({}),
  }),
}));

const { POST } = await import("@/app/api/shopping/route");

const KEY = "unit-test-key-0123456789abcdefghijklmnop";
const OTHER_KEY = "unit-test-key-zyxwvutsrqponmlkjihgfedcba";
const hash = (key: string) => createHash("sha256").update(key).digest("hex");

interface Options {
  key?: string | null;
  body?: string;
  headers?: Record<string, string>;
  url?: string;
}

function send({
  key = KEY,
  body = JSON.stringify({ items: ["Milk"] }),
  headers = {},
  url = "http://localhost/api/shopping",
}: Options = {}) {
  return POST(
    new NextRequest(url, {
      method: "POST",
      body,
      headers: {
        "content-type": "application/json",
        ...(key !== null && { authorization: `Bearer ${key}` }),
        ...headers,
      },
    }),
  );
}

beforeEach(() => {
  runTransaction.mockReset();
  runTransaction.mockResolvedValue(undefined);
  vi.stubEnv("SHOPPING_API_KEYS", `test:${hash(KEY)}`);
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

test("adds items with a valid key", async () => {
  const response = await send({
    body: JSON.stringify({ items: [" Milk ", "Eggs"] }),
  });
  expect(response.status).toBe(200);
  expect(await response.json()).toEqual({ ok: true, received: 2 });
  expect(response.headers.get("cache-control")).toBe("no-store");
  expect(runTransaction).toHaveBeenCalledOnce();
});

describe("refuses without touching Firestore", () => {
  test.each([
    ["no key", { key: null }],
    ["a wrong key", { key: OTHER_KEY }],
    ["a key that is too short", { key: "short" }],
    ["a key with a space", { key: `${KEY} x` }],
    [
      "a key that is not a Bearer token",
      { key: null, headers: { authorization: `Basic ${KEY}` } },
    ],
    [
      "a key only in the URL",
      { key: null, url: `http://localhost/api/shopping?key=${KEY}` },
    ],
  ])("%s gives 401", async (_name, options) => {
    const response = await send(options);
    expect(response.status).toBe(401);
    expect(response.headers.get("www-authenticate")).toBe("Bearer");
    expect(runTransaction).not.toHaveBeenCalled();
  });

  test.each([
    ["is unset", undefined],
    ["is empty", ""],
    ["holds the key rather than its hash", `test:${KEY}`],
    ["has no label", hash(KEY)],
  ])("a valid key gives 401 when the setting %s", async (_name, setting) => {
    vi.stubEnv("SHOPPING_API_KEYS", setting);
    expect((await send()).status).toBe(401);
    expect(runTransaction).not.toHaveBeenCalled();
  });

  test("a request from a browser gives 403", async () => {
    const response = await send({
      headers: { origin: "https://example.com" },
    });
    expect(response.status).toBe(403);
    expect(runTransaction).not.toHaveBeenCalled();
  });

  test.each([
    ["not JSON", "milk"],
    ["no items", JSON.stringify({})],
    ["an empty list", JSON.stringify({ items: [] })],
    ["items that are not text", JSON.stringify({ items: [1] })],
    ["an empty item", JSON.stringify({ items: ["  "] })],
    [
      "an item over 255 characters",
      JSON.stringify({ items: ["a".repeat(256)] }),
    ],
    ["an item with a new line", JSON.stringify({ items: ["Milk\nEggs"] })],
    [
      "more than 20 items",
      JSON.stringify({
        items: Array.from({ length: 21 }, (_, i) => String(i)),
      }),
    ],
    ["an ID", JSON.stringify({ items: ["Milk"], id: "item-limes" })],
    ["other fields", JSON.stringify({ items: ["Milk"], checked: true })],
  ])("%s gives 400", async (_name, body) => {
    expect((await send({ body })).status).toBe(400);
    expect(runTransaction).not.toHaveBeenCalled();
  });

  test("a body over 8 KB gives 413", async () => {
    const body = JSON.stringify({ items: ["a".repeat(9000)] });
    expect((await send({ body })).status).toBe(413);
    expect(runTransaction).not.toHaveBeenCalled();
  });

  test("a body over 8 KB without a length gives 413", async () => {
    const body = JSON.stringify({ items: ["a".repeat(9000)] });
    const response = await POST(
      new NextRequest("http://localhost/api/shopping", {
        method: "POST",
        // A stream has no Content-Length, so the size is checked once read
        body: new Blob([body]).stream(),
        duplex: "half",
        headers: { authorization: `Bearer ${KEY}` },
      }),
    );
    expect(response.status).toBe(413);
    expect(runTransaction).not.toHaveBeenCalled();
  });
});

describe("the list name", () => {
  test.each([
    ["a name", "Hardware", 200],
    ["a name with spaces around it", "  Hardware  ", 200],
    ["no name", undefined, 200],
    ["an empty name", "  ", 400],
    ["a name over 50 characters", "x".repeat(51), 400],
    ["a name with a line break", "Hard\nware", 400],
    ["a name that is not text", 5, 400],
  ])("%s gives %i", async (_, list, status) => {
    const response = await send({
      body: JSON.stringify({ items: ["Milk"], list }),
    });
    expect(response.status).toBe(status);
    expect(runTransaction).toHaveBeenCalledTimes(status === 200 ? 1 : 0);
  });
});

test("accepts any of several keys", async () => {
  vi.stubEnv(
    "SHOPPING_API_KEYS",
    `chatgpt:${hash(OTHER_KEY)}, shortcuts:${hash(KEY)}`,
  );
  expect((await send()).status).toBe(200);
  expect((await send({ key: OTHER_KEY })).status).toBe(200);
});

test("never shows the key in replies or logs", async () => {
  const logged: unknown[] = [];
  for (const method of ["log", "info", "warn", "error", "debug"] as const) {
    vi.spyOn(console, method).mockImplementation((...args: unknown[]) => {
      logged.push(...args);
    });
  }
  runTransaction.mockRejectedValue(new Error("Firestore is down"));

  const replies = await Promise.all([
    send(),
    send({ key: OTHER_KEY }),
    send({ body: "milk" }),
  ]);
  expect(replies.map((response) => response.status)).toEqual([503, 401, 400]);
  const text = [
    ...(await Promise.all(replies.map((response) => response.text()))),
    ...logged.map((entry) =>
      entry instanceof Error
        ? `${entry.message} ${entry.stack ?? ""}`
        : String(entry),
    ),
  ].join("\n");
  expect(text).not.toContain(KEY);
  expect(text).not.toContain(OTHER_KEY);
  expect(text).not.toContain(hash(KEY));
});
