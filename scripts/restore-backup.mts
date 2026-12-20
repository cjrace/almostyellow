// Loads a backup snapshot into the local Firestore emulator, to check it or
// to recover records from it. Refuses to run against anything but a demo-
// project on the emulators. See docs/backups.md.
//
//   pnpm emulators   (in another terminal)
//   GCLOUD_PROJECT=demo-almostyellow FIRESTORE_EMULATOR_HOST=127.0.0.1:8080 \
//     FIREBASE_AUTH_EMULATOR_HOST=127.0.0.1:9099 \
//     node scripts/restore-backup.mts <snapshot.json>

import { readFile } from "node:fs/promises";
import { initializeApp } from "firebase-admin/app";
import { getFirestore } from "firebase-admin/firestore";
import { assertEmulatorEnvironment } from "../tests/firebase/guard.ts";
import { restoreSnapshot } from "./backup/restore.mts";
import type { Snapshot } from "./backup/snapshot.mts";

const { projectId } = assertEmulatorEnvironment();

const file = process.argv[2];
if (!file) {
  console.error("Usage: node scripts/restore-backup.mts <snapshot.json>");
  process.exit(1);
}

const snapshot = JSON.parse(await readFile(file, "utf8")) as Snapshot;
const db = getFirestore(initializeApp({ projectId }));
const count = await restoreSnapshot(db, snapshot);
console.log(`Restored ${String(count)} documents into ${projectId}.`);
