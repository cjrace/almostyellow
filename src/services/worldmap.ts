"use server";

import { FieldValue } from "firebase-admin/firestore";
import { revalidatePath } from "next/cache";
import { requireAuth } from "@/auth";
import { adminDb } from "@/firebase/admin";
import { CountryVisitChange } from "@/firebase/records";
import {
  isCountryCode,
  withMark,
  type CountryVisits,
  type VisitMark,
} from "@/worldmap/visits";

// The world map is public, so it is read on the server and needs no sign-in.
// Each country anyone has been to has a document named by its ISO code; a
// country nobody has been to has none. Browsers can't write to the
// collection, so these actions are the only way to change it.

const COLLECTION = "visitedCountries";

interface StoredVisits {
  cam?: unknown;
  laura?: unknown;
  camDrove?: unknown;
}

// Reads a stored document. Driving only counts where Cam has been, which
// the actions below always keep true.
function visitsFrom(code: string, data: StoredVisits): CountryVisits {
  const cam = data.cam === true;
  return {
    code,
    cam,
    laura: data.laura === true,
    camDrove: cam && data.camDrove === true,
  };
}

export async function readVisitedCountries(): Promise<CountryVisits[]> {
  try {
    const snapshot = await adminDb().collection(COLLECTION).get();
    return (
      snapshot.docs
        // Ignore anything that isn't a country on the map
        .filter((doc) => isCountryCode(doc.id))
        .map((doc) => visitsFrom(doc.id, doc.data() as StoredVisits))
        .filter((visits) => visits.cam || visits.laura)
    );
  } catch (error) {
    console.error("Database Error:", error);
    throw new Error("Failed to fetch the visited countries.", {
      cause: error,
    });
  }
}

// Changes one tick for a country: whether one person has been, or whether
// Cam has driven there. Leaves the other ticks as they are, apart from
// keeping driving and Cam's visit in step, and returns the country's visits
// afterwards.
export async function setCountryVisited(
  code: string,
  mark: VisitMark,
  value: boolean,
): Promise<CountryVisits> {
  await requireAuth();

  const change = CountryVisitChange.parse({ code, mark, value });
  const ref = adminDb().collection(COLLECTION).doc(change.code);

  try {
    const saved = await adminDb().runTransaction(async (tx) => {
      const snapshot = await tx.get(ref);
      const stored = visitsFrom(change.code, snapshot.data() ?? {});
      const visits: CountryVisits = {
        ...withMark(stored, change.mark, change.value),
        code: change.code,
      };

      if (visits.cam || visits.laura) {
        tx.set(ref, {
          cam: visits.cam,
          laura: visits.laura,
          camDrove: visits.camDrove,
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
