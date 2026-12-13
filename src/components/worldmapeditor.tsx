"use client";

import { useState } from "react";
import {
  Checkbox,
  Group,
  Stack,
  Switch,
  Table,
  Text,
  TextInput,
} from "@mantine/core";
import { IconSearch } from "@tabler/icons-react";
import { setCountryVisited } from "@/services/worldmap";
import { countries } from "@/worldmap/countries";
import {
  travellerNames,
  travellers,
  type CountryVisits,
  type Traveller,
} from "@/worldmap/visits";

type Visits = Record<string, { cam: boolean; laura: boolean }>;

// Accents and case don't matter when searching, so "aland" finds Åland
function simplify(text: string) {
  return text
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toLowerCase();
}

// Ticks who has been to each country. Each tick is saved straight away.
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
  const [visitedOnly, setVisitedOnly] = useState(false);
  const [message, setMessage] = useState("");

  const visitsFor = (code: string) =>
    visits[code] ?? { cam: false, laura: false };
  const count = (traveller: Traveller) =>
    Object.values(visits).filter((visit) => visit[traveller]).length;

  const query = simplify(search.trim());
  const shown = countries.filter(
    ({ code, name }) =>
      simplify(name).includes(query) &&
      (!visitedOnly || visitsFor(code).cam || visitsFor(code).laura),
  );

  async function change(
    code: string,
    name: string,
    traveller: Traveller,
    visited: boolean,
  ) {
    const key = `${code}-${traveller}`;
    // Leave the box enabled, so it keeps focus, but wait for one save to
    // finish before starting another for the same box
    if (saving.has(key)) return;
    const before = visitsFor(code);
    setVisits((current) => ({
      ...current,
      [code]: { ...before, [traveller]: visited },
    }));
    setSaving((current) => new Set(current).add(key));
    setMessage("");

    try {
      const saved = await setCountryVisited(code, traveller, visited);
      setVisits((current) => ({
        ...current,
        [code]: { cam: saved.cam, laura: saved.laura },
      }));
      setMessage(
        `Saved: ${travellerNames[traveller]} ${visited ? "has been" : "hasn't been"} to ${name}.`,
      );
    } catch {
      setVisits((current) => ({ ...current, [code]: before }));
      setMessage(
        `Couldn't save ${name} for ${travellerNames[traveller]}. Please try again.`,
      );
    } finally {
      setSaving((current) => {
        const next = new Set(current);
        next.delete(key);
        return next;
      });
    }
  }

  return (
    <Stack gap="md">
      <Text>
        Cam has been to {count("cam")} countries and Laura to {count("laura")}.
        Changes are saved as soon as you tick or untick a box.
      </Text>

      <Group align="flex-end">
        <TextInput
          label="Find a country"
          leftSection={<IconSearch size={16} aria-hidden />}
          value={search}
          onChange={(event) => {
            setSearch(event.currentTarget.value);
          }}
          style={{ flex: "1 1 16rem" }}
        />
        <Switch
          label="Only countries we've been to"
          checked={visitedOnly}
          onChange={(event) => {
            setVisitedOnly(event.currentTarget.checked);
          }}
          mb={8}
        />
      </Group>

      <Text role="status" size="sm" mih="1.5em">
        {message}
      </Text>

      <Table striped highlightOnHover stickyHeader>
        <Table.Caption>
          {shown.length === countries.length
            ? `All ${String(countries.length)} countries`
            : `${String(shown.length)} of ${String(countries.length)} countries`}
        </Table.Caption>
        <Table.Thead>
          <Table.Tr>
            <Table.Th scope="col">Country</Table.Th>
            {travellers.map((traveller) => (
              <Table.Th key={traveller} scope="col" ta="center" w="6rem">
                {travellerNames[traveller]}
              </Table.Th>
            ))}
          </Table.Tr>
        </Table.Thead>
        <Table.Tbody>
          {shown.map(({ code, name }) => (
            <Table.Tr key={code}>
              <Table.Th scope="row" fw="normal">
                {name}
              </Table.Th>
              {travellers.map((traveller) => (
                <Table.Td key={traveller}>
                  <Group justify="center">
                    <Checkbox
                      aria-label={`${travellerNames[traveller]} has been to ${name}`}
                      checked={visitsFor(code)[traveller]}
                      onChange={(event) => {
                        void change(
                          code,
                          name,
                          traveller,
                          event.currentTarget.checked,
                        );
                      }}
                    />
                  </Group>
                </Table.Td>
              ))}
            </Table.Tr>
          ))}
        </Table.Tbody>
      </Table>
      {shown.length === 0 ? (
        <Text c="dimmed">No countries match &quot;{search}&quot;.</Text>
      ) : null}
    </Stack>
  );
}
