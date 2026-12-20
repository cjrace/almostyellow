// Writes a backup snapshot into Firestore, keeping document IDs and turning
// saved timestamps back into Firestore timestamps. Only ever pointed at the
// emulator, see scripts/restore-backup.mts and docs/backups.md.

import { Timestamp, type Firestore } from "firebase-admin/firestore";
import type { Json, Snapshot } from "./snapshot.mts";

// Firestore's timestamp string, such as 2026-12-20T03:17:00.123456Z, back
// into a Timestamp without losing the nanoseconds
export function toTimestamp(value: string) {
  const match = /^(.*?)(?:\.(\d+))?Z$/.exec(value);
  if (!match) throw new Error(`Not a Firestore timestamp: ${value}`);
  const seconds = Math.floor(Date.parse(`${match[1]}Z`) / 1000);
  const nanoseconds = Number((match[2] ?? "").padEnd(9, "0").slice(0, 9));
  if (Number.isNaN(seconds))
    throw new Error(`Not a Firestore timestamp: ${value}`);
  return new Timestamp(seconds, nanoseconds);
}

function fromJson(value: Json): unknown {
  if (Array.isArray(value)) return value.map(fromJson);
  if (value !== null && typeof value === "object") {
    const keys = Object.keys(value);
    if (keys.length === 1 && typeof value.__timestamp === "string") {
      return toTimestamp(value.__timestamp);
    }
    return Object.fromEntries(keys.map((key) => [key, fromJson(value[key])]));
  }
  return value;
}

// Overwrites documents with the same ID and leaves others alone
export async function restoreSnapshot(db: Firestore, snapshot: Snapshot) {
  const writer = db.bulkWriter();
  let count = 0;
  for (const [collection, documents] of Object.entries(snapshot.collections)) {
    for (const [id, fields] of Object.entries(documents)) {
      void writer.set(
        db.doc(`${collection}/${id}`),
        fromJson(fields) as object,
      );
      count++;
    }
  }
  await writer.close();
  return count;
}
