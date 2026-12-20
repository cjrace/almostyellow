"use client";

import {
  NativeSelect,
  Text,
  TextInput,
  ActionIcon,
  Group,
  SimpleGrid,
} from "@mantine/core";
import { useState } from "react";
import styles from "@/styles/cocktails.module.css";
import CocktailBox from "@/components/cocktailbox";
import { trackEventOncePerView } from "@/components/analytics";
import { IconX } from "@tabler/icons-react";

export interface Cocktail {
  name: string;
  spirits: string[];
  rating: number;
  photoUrl: string;
  recipe: {
    ingredients: string[];
    instructions: string[];
  };
}

export default function Cocktails({ cocktails }: { cocktails: Cocktail[] }) {
  // Generate the dropdown options
  const uniqueSpirits = [
    "All spirits",
    ...new Set(cocktails.flatMap((cocktail) => cocktail.spirits).sort()),
  ];

  const [selectedSpirits, setSelectedSpirits] = useState<string[]>([]);
  const [searchQuery, setSearchQuery] = useState("");

  const handleSearch = (event: React.ChangeEvent<HTMLInputElement>) => {
    setSearchQuery(event.target.value);
    if (event.target.value.trim()) trackEventOncePerView("search:cocktails");
  };

  const handleChange = (value: string) => {
    // Counts that the filter was used, never which spirit
    if (value !== "All spirits") trackEventOncePerView("filter:cocktails");
    setSelectedSpirits(value === "All spirits" ? [] : [value]);
  };

  const filteredCocktails = cocktails.filter((cocktail) => {
    return (
      selectedSpirits.length === 0 || // Show all if no spirits selected
      cocktail.spirits.some((spirit) => selectedSpirits.includes(spirit)) // Show if any selected spirit matches
    );
  });

  const searchedCocktails = filteredCocktails.filter((cocktail) =>
    cocktail.name.toLowerCase().includes(searchQuery.toLowerCase()),
  );

  return (
    <>
      <Group my="md">
        <NativeSelect
          aria-label="Filter by base spirit"
          value={
            selectedSpirits.length === 0 ? "All spirits" : selectedSpirits[0]
          }
          onChange={(event) => {
            handleChange(event.target.value);
          }}
          data={uniqueSpirits}
          style={{ minWidth: 200 }}
        />

        <TextInput
          aria-label="Search cocktail names"
          placeholder="Search cocktail names..."
          value={searchQuery}
          onChange={handleSearch}
          style={{ flex: 1, minWidth: 200 }}
          rightSection={
            searchQuery && (
              <ActionIcon
                onClick={() => {
                  setSearchQuery("");
                }}
                variant="default"
                aria-label="Clear search query"
              >
                <IconX />
              </ActionIcon>
            )
          }
        />
      </Group>

      {/* Read out as the search or filters change the results */}
      <Text m="xs" role="status">
        Showing {searchedCocktails.length} of {cocktails.length} cocktails
      </Text>

      {/* Cards flow into as many columns as fit, one on a phone */}
      <SimpleGrid minColWidth="min(100%, 22rem)" verticalSpacing={0}>
        {searchedCocktails
          .sort((a, b) => a.name.localeCompare(b.name)) // Sort alphabetically
          .map((cocktail, index) => (
            <div key={cocktail.name} className={styles.cocktailCard}>
              <CocktailBox {...cocktail} eager={index === 0} />
            </div>
          ))}
      </SimpleGrid>
    </>
  );
}
