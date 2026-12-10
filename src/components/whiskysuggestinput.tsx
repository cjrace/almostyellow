"use client";

import { Autocomplete, type AutocompleteProps } from "@mantine/core";
import { matchesSuggestion } from "@/whiskyjournal/suggestions";

// A text box that suggests the values already in the journal, so a new entry
// can match an old one, while still taking anything typed
// Mantine leaves applying the limit to a custom filter
const filter: AutocompleteProps["filter"] = ({ options, search, limit }) =>
  options
    .filter(
      (option) => "label" in option && matchesSuggestion(option.label, search),
    )
    .slice(0, limit);

// The list stays inside the form rather than a portal, so it is within the
// page's main landmark for screen readers
export const WhiskySuggestInput = (props: AutocompleteProps) => (
  <Autocomplete
    filter={filter}
    limit={20}
    maxDropdownHeight={240}
    comboboxProps={{ withinPortal: false }}
    {...props}
  />
);
