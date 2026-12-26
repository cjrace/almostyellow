"use client";

import Link from "next/link";
import { useState } from "react";
import {
  Select,
  Button,
  Group,
  Text,
  Accordion,
  TextInput,
  ActionIcon,
} from "@mantine/core";
import { IconX, IconDownload, IconPlus } from "@tabler/icons-react";
import { toCsv } from "@/whiskyjournal/csv";
import { matchesSearch } from "@/whiskyjournal/search";
import { WhiskyCard } from "@/components/whiskycard";
import {
  trackEventOncePerView,
  type AnalyticsEvent,
} from "@/components/analytics";
import BackToTop from "@/components/backtotop";

export interface Whisky {
  last_edited: Date;
  whisky_id: string;
  name: string;
  distillery: string;
  country_region: string;
  age: number;
  grain: string;
  abv: number;
  rating: number;
  price: number;
  notes: string;
}

// Sets a filter, and counts that it was used when it is set to something. The
// event names the filter only, never the value chosen, and clearing sends none
function usedFilter(
  set: (value: string | null) => void,
  event: AnalyticsEvent,
) {
  return (value: string | null) => {
    set(value);
    if (value !== null) trackEventOncePerView(event);
  };
}

// The page reads the journal on the server, so it arrives with the HTML
export default function WhiskyJournal({ whiskies }: { whiskies: Whisky[] }) {
  const whiskyData = whiskies;

  const [grainFilter, setGrainFilter] = useState<string | null>(null);
  const [distilleryFilter, setDistilleryFilter] = useState<string | null>(null);
  const [ratingFilter, setRatingFilter] = useState<string | null>(null);
  const [priceFilter, setPriceFilter] = useState<string | null>(null);
  const [countryRegionFilter, setCountryRegionFilter] = useState<string | null>(
    null,
  );
  const [sortOption, setSortOption] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState("");

  const handleSearch = (event: React.ChangeEvent<HTMLInputElement>) => {
    setSearchQuery(event.target.value);
  };

  const filteredWhiskyData = whiskies.filter((whisky) => {
    return (
      (!grainFilter || whisky.grain === grainFilter) &&
      (!distilleryFilter || whisky.distillery === distilleryFilter) &&
      (!ratingFilter || whisky.rating.toString() === ratingFilter) &&
      (!priceFilter || whisky.price.toString() === priceFilter) &&
      (!countryRegionFilter || whisky.country_region === countryRegionFilter)
    );
  });

  const sortedWhiskyData = [...filteredWhiskyData].sort((a, b) => {
    switch (sortOption) {
      case "alphabetical":
        return a.name.localeCompare(b.name);
      case "distillery":
        return a.distillery.localeCompare(b.distillery);
      case "ratingAsc":
        return a.rating - b.rating;
      case "ratingDesc":
        return b.rating - a.rating;
      case "priceAsc":
        return a.price - b.price;
      case "priceDesc":
        return b.price - a.price;
      case "ageAsc":
        return a.age - b.age;
      case "ageDesc":
        return b.age - a.age;
      default:
        return 0;
    }
  });

  const searchedWhiskyData = sortedWhiskyData.filter((whisky) =>
    matchesSearch(whisky, searchQuery),
  );

  const grainOptions = Array.from(
    new Set(searchedWhiskyData.map((whisky) => whisky.grain)),
  ).sort();

  const distilleryOptions = Array.from(
    new Set(searchedWhiskyData.map((whisky) => whisky.distillery)),
  ).sort();

  const ratingOptions = Array.from(
    new Set(searchedWhiskyData.map((whisky) => whisky.rating.toString())),
  ).sort((a, b) => parseFloat(a) - parseFloat(b));

  const countryRegionOptions = Array.from(
    new Set(searchedWhiskyData.map((whisky) => whisky.country_region)),
  ).sort();

  const clearAllFilters = () => {
    setGrainFilter(null);
    setDistilleryFilter(null);
    setRatingFilter(null);
    setPriceFilter(null);
    setCountryRegionFilter(null);
    setSortOption(null);
    setSearchQuery("");
  };

  const sortOptions = [
    { value: "alphabetical", label: "Alphabetical A-Z" },
    { value: "distillery", label: "Distillery A-Z" },
    { value: "ratingAsc", label: "Rating Ascending" },
    { value: "ratingDesc", label: "Rating Descending" },
    { value: "ageAsc", label: "Age Ascending" },
    { value: "ageDesc", label: "Age Descending" },
  ];

  const exportToCSV = () => {
    const headers = [
      "Last Edited",
      "Whisky ID",
      "Name",
      "Distillery",
      "Country/Region",
      "Age",
      "Whisky type",
      "ABV",
      "Rating",
      "Price",
      "Notes",
    ];
    const rows = searchedWhiskyData.map((whisky) => [
      whisky.last_edited.toISOString(),
      whisky.whisky_id,
      whisky.name,
      whisky.distillery,
      whisky.country_region,
      String(whisky.age),
      whisky.grain,
      String(whisky.abv),
      String(whisky.rating),
      String(whisky.price),
      whisky.notes,
    ]);

    // A data: URL would be cut short at the first #, so download a Blob
    const blob = new Blob([toCsv(headers, rows)], {
      type: "text/csv;charset=utf-8",
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.setAttribute("href", url);
    const today = new Date().toISOString().split("T")[0];
    link.setAttribute("download", `whisky_journal_${today}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    // Revoking at once could stop the download in some browsers
    setTimeout(() => {
      URL.revokeObjectURL(url);
    }, 40_000);
  };

  return (
    <>
      <Group mb="xl" justify="flex-end">
        <Button
          variant="default"
          component={Link}
          href="/admin/whiskyjournal/add"
          leftSection={<IconPlus />}
        >
          Add new whisky
        </Button>
      </Group>

      <Accordion variant="contained" mb="md">
        <Accordion.Item value="Sort and filter">
          <Accordion.Control>Sort and filter</Accordion.Control>
          <Accordion.Panel>
            <Group mb="md">
              <Select
                label="Whisky type"
                placeholder="Select whisky type"
                data={grainOptions}
                value={grainFilter}
                onChange={usedFilter(setGrainFilter, "filter:whisky-grain")}
                clearable
              />
              <Select
                label="Distillery"
                placeholder="Select distillery"
                data={distilleryOptions}
                searchable
                nothingFoundMessage="No distilleries found"
                value={distilleryFilter}
                onChange={usedFilter(
                  setDistilleryFilter,
                  "filter:whisky-distillery",
                )}
                clearable
              />
              <Select
                label="Rating"
                placeholder="Select rating"
                data={ratingOptions}
                value={ratingFilter}
                onChange={usedFilter(setRatingFilter, "filter:whisky-rating")}
                clearable
              />
              <Select
                label="Price"
                placeholder="Select price range"
                data={[
                  { value: "1", label: "Under £40 a bottle" },
                  { value: "2", label: "£40 - £85 a bottle" },
                  { value: "3", label: "Over £85 a bottle" },
                ]}
                value={priceFilter}
                onChange={usedFilter(setPriceFilter, "filter:whisky-price")}
                clearable
              />
              <Select
                label="Region"
                placeholder="Select region"
                data={countryRegionOptions}
                value={countryRegionFilter}
                onChange={usedFilter(
                  setCountryRegionFilter,
                  "filter:whisky-region",
                )}
                clearable
              />
              <Select
                label="Sort by"
                placeholder="Select sorting option"
                data={sortOptions}
                value={sortOption}
                onChange={setSortOption}
                clearable
              />
            </Group>
            <Group justify="flex-end">
              <Button onClick={clearAllFilters} size="md" variant="outline">
                Clear All Filters
              </Button>
            </Group>
          </Accordion.Panel>
        </Accordion.Item>
      </Accordion>

      <Group justify="space-between">
        <TextInput
          mb="md"
          aria-label="Search whisky names and distilleries"
          placeholder="Search whisky names or distilleries..."
          value={searchQuery}
          onChange={handleSearch}
          style={{ flex: 1, minWidth: 100 }}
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

        <Button
          onClick={exportToCSV}
          mb="md"
          variant="default"
          leftSection={<IconDownload />}
        >
          Download CSV
        </Button>
      </Group>

      {/* Read out as the search or filters change the results */}
      <Text m="sm" role="status">
        Showing {searchedWhiskyData.length} of {whiskyData.length} whiskies
      </Text>

      {searchedWhiskyData.map((whisky) => (
        <div key={whisky.whisky_id}>
          <WhiskyCard {...whisky} />
        </div>
      ))}
      <BackToTop />
    </>
  );
}
