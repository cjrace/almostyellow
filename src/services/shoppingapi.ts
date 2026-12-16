import "server-only";
import { createHash, timingSafeEqual } from "node:crypto";
import { FieldValue } from "firebase-admin/firestore";
import { adminDb } from "@/firebase/admin";

// The shopping list's API for outside services such as a ChatGPT Action, see
// docs/shoppingapi.md. It can only ever add items: there is deliberately no
// way here to read, change or delete what is already on the list, and nothing
// from the list is ever sent back. Keep it that way.

const COLLECTION = "shoppingItems";

// The Security Rules and the page refuse anything longer
export const MAX_TEXT_LENGTH = 255;
export const MAX_ITEMS_PER_REQUEST = 20;

// For each key
const REQUESTS_PER_MINUTE = 10;
const ITEMS_PER_DAY = 100;
const MINUTE_MS = 60 * 1000;
const DAY_MS = 24 * 60 * 60 * 1000;

export class ShoppingApiError extends Error {
  constructor(readonly code: "rate_limited") {
    super(code);
  }
}

// SHOPPING_API_KEYS holds "label:sha256hex" pairs separated by commas. Only
// hashes are stored, so the setting itself is not a working key. Entries that
// are not in that form are ignored, so a mistake turns a key off rather than
// letting anything through.
function configuredKeys() {
  return (process.env.SHOPPING_API_KEYS ?? "")
    .split(",")
    .map((entry) => entry.trim())
    .map((entry) => /^([a-z0-9-]{1,32}):([a-f0-9]{64})$/.exec(entry))
    .filter((match) => match !== null)
    .map(([, label, hash]) => ({ label, hash: Buffer.from(hash, "hex") }));
}

// Returns the label of the key in an Authorization header, or null. Keys are
// compared as hashes in constant time, and every configured key is checked so
// the time taken does not depend on which one matched.
export function checkApiKey(authorization: string | null): string | null {
  const key = /^Bearer ([A-Za-z0-9_-]{32,128})$/.exec(authorization ?? "")?.[1];
  if (!key) return null;
  const hash = createHash("sha256").update(key).digest();
  let label: string | null = null;
  for (const entry of configuredKeys()) {
    if (timingSafeEqual(hash, entry.hash)) label ??= entry.label;
  }
  return label;
}

const normalise = (text: string) =>
  text.trim().replace(/\s+/g, " ").toLocaleLowerCase("en-GB");

// Adds items to the bottom of the main list, skipping any already on it and
// not yet ticked, so a retried request does not add things twice. Items on the
// extra lists (those with a listId) are ignored, and none are added to them. The caller is never
// told what was skipped, as that would tell them what is on the list. `now` is
// only passed by tests, to move between rate limit windows.
export async function addShoppingItems(
  label: string,
  texts: string[],
  now = Date.now(),
) {
  const db = adminDb();
  const items = db.collection(COLLECTION);
  const limitRef = db.doc(`apiLimits/shopping-${label}`);

  await db.runTransaction(async (tx) => {
    const [limit, unticked] = await Promise.all([
      tx.get(limitRef),
      tx.get(items.where("checked", "==", false).select("text", "listId")),
    ]);

    const minuteStart = limit.get("minuteStart") as number | undefined;
    const dayStart = limit.get("dayStart") as number | undefined;
    const newMinute =
      minuteStart === undefined || minuteStart + MINUTE_MS <= now;
    const newDay = dayStart === undefined || dayStart + DAY_MS <= now;
    const requests = newMinute ? 0 : (limit.get("requests") as number);
    const itemsToday = newDay ? 0 : (limit.get("items") as number);
    if (
      requests >= REQUESTS_PER_MINUTE ||
      itemsToday + texts.length > ITEMS_PER_DAY
    ) {
      throw new ShoppingApiError("rate_limited");
    }
    tx.set(limitRef, {
      minuteStart: newMinute ? now : minuteStart,
      requests: requests + 1,
      dayStart: newDay ? now : dayStart,
      items: itemsToday + texts.length,
    });

    const seen = new Set(
      unticked.docs
        .filter((doc) => doc.get("listId") === undefined)
        .map((doc) => normalise(String(doc.get("text")))),
    );
    let index = 0;
    for (const text of texts) {
      const key = normalise(text);
      if (seen.has(key)) continue;
      seen.add(key);
      // A new ID every time, and create() refuses to write over a document
      // that exists, so nothing already on the list can be replaced
      tx.create(items.doc(), {
        text,
        checked: false,
        order: now + index,
        createdAt: FieldValue.serverTimestamp(),
        updatedAt: FieldValue.serverTimestamp(),
        updatedBy: `api:${label}`,
      });
      index++;
    }
  });
}
