import type { RulesTestContext } from "@firebase/rules-unit-testing";
import type { Firestore } from "firebase/firestore";

// The rules testing library types this as the compat SDK's Firestore, which the
// modular functions accept at runtime.
export const contextFirestore = (context: RulesTestContext): Firestore =>
  context.firestore() as unknown as Firestore;
