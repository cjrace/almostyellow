// Saves today's snapshot of the public Firestore collections into a folder,
// then keeps only the newest 30 daily and 12 monthly snapshots, and every
// yearly one. Run daily by
// .github/workflows/backup.yml. See docs/backups.md.
//
//   FIREBASE_PROJECT_ID=<project> node scripts/backup.mts <folder>
//
// FIREBASE_API_KEY is optional. FIRESTORE_EMULATOR_HOST reads from the
// emulator instead of the live project.

import { mkdir, readdir, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import {
  KEEP_DAILY,
  KEEP_MONTHLY,
  exportSnapshot,
  filesToPrune,
  snapshotPaths,
} from "./backup/snapshot.mts";

const folder = process.argv[2];
const projectId = process.env.FIREBASE_PROJECT_ID;
if (!folder || !projectId) {
  console.error(
    "Usage: FIREBASE_PROJECT_ID=<project> node scripts/backup.mts <folder>",
  );
  process.exit(1);
}

const emulator = process.env.FIRESTORE_EMULATOR_HOST;
const baseUrl = emulator
  ? `http://${emulator}`
  : "https://firestore.googleapis.com";

// Throws before anything is written if a read fails
const snapshot = await exportSnapshot(
  baseUrl,
  projectId,
  process.env.FIREBASE_API_KEY || undefined,
);
const contents = `${JSON.stringify(snapshot, null, 2)}\n`;

const paths = snapshotPaths(new Date());
for (const [kind, keep] of [
  ["daily", KEEP_DAILY],
  ["monthly", KEEP_MONTHLY],
  ["yearly", Infinity],
] as const) {
  const directory = path.join(folder, kind);
  await mkdir(directory, { recursive: true });
  await writeFile(path.join(folder, paths[kind]), contents);
  for (const name of filesToPrune(await readdir(directory), keep)) {
    await rm(path.join(directory, name));
  }
}

const counts = Object.entries(snapshot.collections)
  .map(
    ([name, documents]) => `${name} ${String(Object.keys(documents).length)}`,
  )
  .join(", ");
console.log(`Saved ${Object.values(paths).join(", ")}: ${counts}`);
