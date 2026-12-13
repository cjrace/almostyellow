"use server";

import { FieldValue } from "firebase-admin/firestore";
import { revalidatePath } from "next/cache";
import { requireAuth } from "@/auth";
import { adminDb } from "@/firebase/admin";
import { CountryVisitChange } from "@/firebase/records";
import {
  isCountryCode,
  type CountryVisits,
  type Traveller,
} from "@/worldmap/visits";

// The world map is public, so it is read on the server and needs no sign-in.
// Each country anyone has been to has a document named by its ISO code; a
// country nobody has been to has none. Browsers can't write to the
// collection, so these actions are the only way to change it.

const COLLECTION = "visitedCountries";

interface StoredVisits {
  cam?: unknown;
  laura?: unknown;
}

export async function readVisitedCountries(): Promise<CountryVisits[]> {
  try {
    const snapshot = await adminDb().collection(COLLECTION).get();
    return (
      snapshot.docs
        // Ignore anything that isn't a country on the map
        .filter((doc) => isCountryCode(doc.id))
        .map((doc) => {
          const data = doc.data() as StoredVisits;
          return {
            code: doc.id,
            cam: data.cam === true,
            laura: data.laura === true,
          };
        })
        .filter((visits) => visits.cam || visits.laura)
    );
  } catch (error) {
    console.error("Database Error:", error);
    throw new Error("Failed to fetch the visited countries.", {
      cause: error,
    });
  }
}

// Marks one person as having been to a country or not, leaving the other
// person's visit as it is, and returns the country's visits afterwards
export async function setCountryVisited(
  code: string,
  traveller: Traveller,
  visited: boolean,
): Promise<CountryVisits> {
  await requireAuth();

  const change = CountryVisitChange.parse({ code, traveller, visited });
  const ref = adminDb().collection(COLLECTION).doc(change.code);

  try {
    const saved = await adminDb().runTransaction(async (tx) => {
      const snapshot = await tx.get(ref);
      const stored = (snapshot.data() ?? {}) as StoredVisits;
      const visits: CountryVisits = {
        code: change.code,
        cam: stored.cam === true,
        laura: stored.laura === true,
        [change.traveller]: change.visited,
      };

      if (visits.cam || visits.laura) {
        tx.set(ref, {
          cam: visits.cam,
          laura: visits.laura,
          updatedAt: FieldValue.serverTimestamp(),
        });
      } else {
        tx.delete(ref);
      }
      return visits;
    });

    // Also drops the browser's copies of these pages, so going back to one
    // shows the change
    revalidatePath("/worldmap");
    revalidatePath("/admin/worldmap");
    return saved;
  } catch (error) {
    console.error("Database Error:", error);
    throw new Error("Failed to update the visited countries.", {
      cause: error,
    });
  }
}
