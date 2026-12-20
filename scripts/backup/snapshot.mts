// Reads the public Firestore collections through the REST API, the same way
// an anonymous browser would, so the Security Rules decide what a backup can
// see and it needs no credential. Uses nothing but fetch, so the backup
// workflow installs no packages. See docs/backups.md.

// Add a collection here once firestore.rules lets anyone read it
export const COLLECTIONS = [
  "whiskies",
  "films",
  "cocktails",
  "uno",
  "unoGames",
  "visitedCountries",
] as const;

export type Json =
  null | boolean | number | string | Json[] | { [key: string]: Json };

export interface Snapshot {
  projectId: string;
  collections: Record<string, Record<string, Record<string, Json>>>;
}

// Firestore's REST encoding of a field value
interface RestValue {
  nullValue?: null;
  booleanValue?: boolean;
  integerValue?: string;
  doubleValue?: number | string;
  timestampValue?: string;
  stringValue?: string;
  arrayValue?: { values?: RestValue[] };
  mapValue?: { fields?: Record<string, RestValue> };
}

interface RestPage {
  documents?: { name: string; fields?: Record<string, RestValue> }[];
  nextPageToken?: string;
}

// Plain JSON with sorted keys, so a file only changes when the data does.
// Timestamps keep Firestore's own string, nanoseconds included.
export function fromRest(value: RestValue): Json {
  if ("nullValue" in value) return null;
  if (value.booleanValue !== undefined) return value.booleanValue;
  if (value.integerValue !== undefined) return Number(value.integerValue);
  if (value.doubleValue !== undefined) return Number(value.doubleValue);
  if (value.timestampValue !== undefined) {
    return { __timestamp: value.timestampValue };
  }
  if (value.stringValue !== undefined) return value.stringValue;
  if (value.arrayValue) return (value.arrayValue.values ?? []).map(fromRest);
  if (value.mapValue) return fieldsFromRest(value.mapValue.fields ?? {});
  throw new Error(
    `Unsupported Firestore value: ${Object.keys(value).join(", ")}`,
  );
}

function fieldsFromRest(fields: Record<string, RestValue>) {
  return Object.fromEntries(
    Object.keys(fields)
      .sort()
      .map((key) => [key, fromRest(fields[key])]),
  );
}

async function readCollection(
  baseUrl: string,
  projectId: string,
  collection: string,
  apiKey?: string,
) {
  const documents: Record<string, Record<string, Json>> = {};
  let pageToken = "";
  do {
    const url = new URL(
      `${baseUrl}/v1/projects/${projectId}/databases/(default)/documents/${collection}`,
    );
    url.searchParams.set("pageSize", "300");
    if (pageToken) url.searchParams.set("pageToken", pageToken);
    if (apiKey) url.searchParams.set("key", apiKey);

    const response = await fetch(url);
    if (!response.ok) {
      throw new Error(
        `Reading ${collection} failed: ${String(response.status)} ${await response.text()}`,
      );
    }
    const page = (await response.json()) as RestPage;
    for (const document of page.documents ?? []) {
      const id = document.name.split("/").at(-1) ?? "";
      documents[id] = fieldsFromRest(document.fields ?? {});
    }
    pageToken = page.nextPageToken ?? "";
  } while (pageToken);

  return Object.fromEntries(
    Object.keys(documents)
      .sort()
      .map((id) => [id, documents[id]]),
  );
}

// Throws rather than return a partial or empty backup
export async function exportSnapshot(
  baseUrl: string,
  projectId: string,
  apiKey?: string,
): Promise<Snapshot> {
  const collections: Snapshot["collections"] = {};
  for (const name of COLLECTIONS) {
    collections[name] = await readCollection(baseUrl, projectId, name, apiKey);
  }
  const problem = missingRecords(collections);
  if (problem) throw new Error(`${problem}, so nothing was saved.`);
  return { projectId, collections };
}

// The live site always has these, so their absence means a wipe or a rules
// mistake rather than real data
export function missingRecords(collections: Snapshot["collections"]) {
  const count = (name: string) => Object.keys(collections[name] ?? {}).length;
  if (count("whiskies") === 0) return "The whisky journal came back empty";
  if (!collections.uno?.scoreboard) return "The Uno scoreboard is missing";
  if (count("unoGames") === 0) return "The Uno history came back empty";
  return undefined;
}

// Yearly snapshots are never pruned
export const KEEP_DAILY = 30;
export const KEEP_MONTHLY = 12;

// The files a snapshot taken on this date is saved as. Each month and year
// keeps its latest snapshot, which stops changing once it has ended.
export function snapshotPaths(date: Date) {
  const day = date.toISOString().slice(0, 10);
  return {
    daily: `daily/${day}.json`,
    monthly: `monthly/${day.slice(0, 7)}.json`,
    yearly: `yearly/${day.slice(0, 4)}.json`,
  };
}

// The latest snapshot in a folder, if any
export function newestSnapshot(names: string[]) {
  return names
    .filter((name) => name.endsWith(".json"))
    .sort()
    .at(-1);
}

// The files to delete so only the newest few remain. The names are dates, so
// they sort in date order.
export function filesToPrune(names: string[], keep: number) {
  return names
    .filter((name) => name.endsWith(".json"))
    .sort()
    .reverse()
    .slice(keep);
}
