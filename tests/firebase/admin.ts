// The Admin SDK connected to the emulators, for tests that set up or check
// records directly. It refuses to run against anything else.
import { getApps, initializeApp } from "firebase-admin/app";
import { getFirestore } from "firebase-admin/firestore";
import { assertEmulatorEnvironment } from "./guard";

export function emulatorApp() {
  const { projectId } = assertEmulatorEnvironment();
  return getApps()[0] ?? initializeApp({ projectId });
}

export function database() {
  return getFirestore(emulatorApp());
}
