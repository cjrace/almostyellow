"use client";

import { useState } from "react";
import {
  Accordion,
  Box,
  Checkbox,
  Group,
  SegmentedControl,
  Stack,
  Table,
  Text,
  TextInput,
} from "@mantine/core";
import { IconSearch } from "@tabler/icons-react";
import { setCountryVisited } from "@/services/worldmap";
import { continents, countries } from "@/worldmap/countries";
import {
  travellerNames,
  travellers,
  type CountryVisits,
  type Traveller,
} from "@/worldmap/visits";

type Visits = Record<string, { cam: boolean; laura: boolean }>;
type Country = (typeof countries)[number];

// Which countries to list: all, those either of us has been to, or those
// neither of us has
type Filter = "all" | "visited" | "unvisited";

const filterOptions: { value: Filter; label: string }[] = [
  { value: "all", label: "All" },
  { value: "visited", label: "Been to" },
  { value: "unvisited", label: "Not been yet" },
];

// Accents and case don't matter when searching, so "aland" finds Åland
function simplify(text: string) {
  return text
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toLowerCase();
}

function CountryTable({
  label,
  rows,
  withContinent,
  visitsFor,
  failed,
  onChange,
}: {
  label: string;
  rows: readonly Country[];
  withContinent: boolean;
  visitsFor: (code: string) => { cam: boolean; laura: boolean };
  // The boxes whose last save failed, as "FR-cam"
  failed: Set<string>;
  onChange: (country: Country, traveller: Traveller, visited: boolean) => void;
}) {
  return (
    <Table striped highlightOnHover aria-label={label}>
      <Table.Thead>
        <Table.Tr>
          <Table.Th scope="col">Country</Table.Th>
          {travellers.map((traveller) => (
            <Table.Th key={traveller} scope="col" ta="center" w="5rem">
              {travellerNames[traveller]}
            </Table.Th>
          ))}
        </Table.Tr>
      </Table.Thead>
      <Table.Tbody>
        {rows.map((country) => (
          <Table.Tr key={country.code}>
            <Table.Th scope="row" fw="normal">
              {country.name}
              {withContinent ? (
                <Text component="span" display="block" size="xs" c="dimmed">
                  {country.continent}
                </Text>
              ) : null}
              {/* Next to the box that went back, as the message at the top of
                  the page is usually out of sight. That one is announced. */}
              {travellers
                .filter((traveller) =>
                  failed.has(`${country.code}-${traveller}`),
                )
                .map((traveller) => (
                  <Text
                    key={traveller}
                    id={`wm-error-${country.code}-${traveller}`}
                    component="span"
                    display="block"
                    size="xs"
                    c="var(--mantine-color-error)"
                  >
                    Couldn&apos;t save for {travellerNames[traveller]}. Please
                    try again.
                  </Text>
                ))}
            </Table.Th>
            {travellers.map((traveller) => (
              <Table.Td key={traveller}>
                <Group justify="center">
                  <Checkbox
                    size="md"
                    aria-label={`${travellerNames[traveller]} has been to ${country.name}`}
                    aria-describedby={
                      failed.has(`${country.code}-${traveller}`)
                        ? `wm-error-${country.code}-${traveller}`
                        : undefined
                    }
                    checked={visitsFor(country.code)[traveller]}
                    onChange={(event) => {
                      onChange(country, traveller, event.currentTarget.checked);
                    }}
                  />
                </Group>
              </Table.Td>
            ))}
          </Table.Tr>
        ))}
      </Table.Tbody>
    </Table>
  );
}

// Ticks who has been to each country, by continent. Each tick is saved
// straight away.
export default function WorldMapEditor({
  visits: initialVisits,
}: {
  visits: CountryVisits[];
}) {
  const [visits, setVisits] = useState<Visits>(() =>
    Object.fromEntries(
      initialVisits.map(({ code, cam, laura }) => [code, { cam, laura }]),
    ),
  );
  const [saving, setSaving] = useState<Set<string>>(() => new Set());
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState<Filter>("all");
  // Countries changed since the filter or search last changed stay listed,
  // so a box doesn't vanish while it has focus
  const [kept, setKept] = useState<Set<string>>(() => new Set());
  const [opened, setOpened] = useState<string[]>([]);
  const [message, setMessage] = useState("");
  const [failed, setFailed] = useState<Set<string>>(() => new Set());

  const visitsFor = (code: string) =>
    visits[code] ?? { cam: false, laura: false };
  const count = (traveller: Traveller, list: readonly Country[]) =>
    list.filter(({ code }) => visitsFor(code)[traveller]).length;

  const query = simplify(search.trim());
  const matchesFilter = ({ code }: Country) => {
    if (filter === "all" || kept.has(code)) return true;
    const { cam, laura } = visitsFor(code);
    return filter === "visited" ? cam || laura : !cam && !laura;
  };
  const shown = countries.filter(
    (country) =>
      simplify(country.name).includes(query) && matchesFilter(country),
  );

  // Says why a search lists nothing, as the filter may be hiding the matches
  let noMatches = "";
  if (query && shown.length === 0) {
    const hidden = countries.some(({ name }) => simplify(name).includes(query));
    const label = filterOptions.find(({ value }) => value === filter)?.label;
    noMatches = hidden
      ? `No countries matching "${search}" are in "${String(label)}". Choose All to see every match.`
      : `No countries match "${search}".`;
  }

  function changeFilter(value: string) {
    setFilter(value as Filter);
    setKept(new Set());
  }

  async function change(
    { code, name }: Country,
    traveller: Traveller,
    visited: boolean,
  ) {
    const key = `${code}-${traveller}`;
    // Leave the box enabled, so it keeps focus, but wait for one save to
    // finish before starting another for the same box
    if (saving.has(key)) return;
    const before = visitsFor(code);
    setKept((current) => new Set(current).add(code));
    setVisits((current) => ({
      ...current,
      [code]: { ...before, [traveller]: visited },
    }));
    setSaving((current) => new Set(current).add(key));
    setMessage("");
    setFailed((current) => {
      const next = new Set(current);
      next.delete(key);
      return next;
    });

    try {
      const saved = await setCountryVisited(code, traveller, visited);
      // Only this person's tick, as a save for the other may be on its way
      setVisits((current) => ({
        ...current,
        [code]: { ...current[code], [traveller]: saved[traveller] },
      }));
      setMessage(
        `Saved: ${travellerNames[traveller]} ${visited ? "has been" : "hasn't been"} to ${name}.`,
      );
    } catch {
      // Put back only this person's tick, as a save for the other person may
      // have finished in the meantime
      setVisits((current) => ({
        ...current,
        [code]: { ...current[code], [traveller]: before[traveller] },
      }));
      setMessage(
        `Couldn't save ${name} for ${travellerNames[traveller]}. Please try again.`,
      );
      setFailed((current) => new Set(current).add(key));
    } finally {
      setSaving((current) => {
        const next = new Set(current);
        next.delete(key);
        return next;
      });
    }
  }

  const onChange = (
    country: Country,
    traveller: Traveller,
    visited: boolean,
  ) => {
    void change(country, traveller, visited);
  };

  return (
    <Stack gap="md">
      <Text>
        Cam has been to {count("cam", countries)} countries and Laura to{" "}
        {count("laura", countries)}. Changes are saved as soon as you tick or
        untick a box.
      </Text>

      <Group align="flex-end">
        <TextInput
          label="Find a country"
          leftSection={<IconSearch size={16} aria-hidden />}
          value={search}
          onChange={(event) => {
            setSearch(event.currentTarget.value);
            setKept(new Set());
          }}
          style={{ flex: "1 1 14rem" }}
        />
        <Box>
          <Text id="wm-filter-label" fw={500} size="sm" mb={4}>
            Show
          </Text>
          <SegmentedControl
            aria-labelledby="wm-filter-label"
            value={filter}
            onChange={changeFilter}
            data={filterOptions}
          />
        </Box>
      </Group>

      <Box>
        <Text role="status" size="sm" mih="1.5em">
          {message}
        </Text>
        {/* Always on the page, so screen readers announce what appears */}
        <Text role="status" c="dimmed">
          {noMatches}
        </Text>
      </Box>

      {query ? (
        // Searching lists every match together, with its continent
        shown.length > 0 ? (
          <CountryTable
            label="Matching countries"
            rows={shown}
            withContinent
            visitsFor={visitsFor}
            failed={failed}
            onChange={onChange}
          />
        ) : null
      ) : (
        <Accordion
          multiple
          order={2}
          value={opened}
          onChange={setOpened}
          variant="separated"
        >
          {continents.map((continent) => {
            const all = countries.filter(
              (country) => country.continent === continent,
            );
            const rows = shown.filter(
              (country) => country.continent === continent,
            );
            return (
              <Accordion.Item key={continent} value={continent}>
                <Accordion.Control>
                  <Text fw={500}>{continent}</Text>
                  <Text size="sm" c="dimmed">
                    Cam {count("cam", all)} of {all.length} · Laura{" "}
                    {count("laura", all)} of {all.length}
                  </Text>
                </Accordion.Control>
                <Accordion.Panel>
                  {rows.length > 0 ? (
                    <CountryTable
                      label={`Countries in ${continent}`}
                      rows={rows}
                      withContinent={false}
                      visitsFor={visitsFor}
                      failed={failed}
                      onChange={onChange}
                    />
                  ) : (
                    <Text c="dimmed" size="sm">
                      {filter === "visited"
                        ? `Neither of us has been anywhere in ${continent} yet.`
                        : `We've been everywhere in ${continent}!`}
                    </Text>
                  )}
                </Accordion.Panel>
              </Accordion.Item>
            );
          })}
        </Accordion>
      )}
    </Stack>
  );
}
