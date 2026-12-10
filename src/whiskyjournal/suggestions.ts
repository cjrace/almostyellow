// Distilleries and regions feed the journal's filters, so the forms suggest
// the values already used to keep new entries consistent with old ones.

export interface WhiskySuggestions {
  distilleries: string[];
  countryRegions: string[];
}

// For when they can't be read: the forms work without them
export const NO_SUGGESTIONS: WhiskySuggestions = {
  distilleries: [],
  countryRegions: [],
};

// Trimmed, without blanks or repeats, in alphabetical order
export function uniqueSorted(values: string[]): string[] {
  return Array.from(
    new Set(values.map((value) => value.trim()).filter(Boolean)),
  ).sort((a, b) => a.localeCompare(b));
}

// The words in lower case, without accents or apostrophes, split at any other
// punctuation or space. So "Scotland: Islay" and "Scotland - Islay" read the
// same, as do "Maker's" and "makers".
function words(text: string): string[] {
  return text
    .normalize("NFD")
    .replace(/[\p{M}'‘’]/gu, "")
    .toLowerCase()
    .split(/[^\p{L}\p{N}]+/u)
    .filter(Boolean);
}

// Whether a suggestion fits what has been typed: every typed word must start
// one of the suggestion's words, in any order
export function matchesSuggestion(option: string, query: string): boolean {
  const optionWords = words(option);
  return words(query).every((typed) =>
    optionWords.some((word) => word.startsWith(typed)),
  );
}
