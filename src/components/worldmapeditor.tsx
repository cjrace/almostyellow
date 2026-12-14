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
  linkedMark,
  markNames,
  visitMarks,
  withMark,
  type CountryVisits,
  type VisitMark,
} from "@/worldmap/visits";

type Ticks = Omit<CountryVisits, "code">;
type Visits = Record<string, Ticks>;
type Country = (typeof countries)[number];

const noTicks: Ticks = { cam: false, laura: false, camDrove: false };

// What each tick box says, for screen readers
function tickLabel(mark: VisitMark, country: string) {
  return mark === "camDrove"
    ? `Cam has driven in ${country}`
    : `${markNames[mark]} has been to ${country}`;
}

// What didn't save, next to the box and at the top of the page
function failedWords(mark: VisitMark) {
  return mark === "camDrove" ? "Cam's driving" : `for ${markNames[mark]}`;
}

// What did save, including the other of Cam's ticks when it moved too
function savedMessage(
  mark: VisitMark,
  value: boolean,
  name: string,
  before: Ticks,
) {
  if (mark === "camDrove") {
    return value
      ? `Saved: Cam has driven in ${name}${before.cam ? "" : ", so he has been there too"}.`
      : `Saved: Cam hasn't driven in ${name}.`;
  }
  const been = `${markNames[mark]} ${value ? "has been" : "hasn't been"} to ${name}`;
  return mark === "cam" && !value && before.camDrove
    ? `Saved: ${been}, so hasn't driven there either.`
    : `Saved: ${been}.`;
}

// Cam's two ticks can change each other, so they save one at a time
function savingKey(code: string, mark: VisitMark) {
  return `${code}-${mark === "laura" ? "laura" : "cam"}`;
}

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
  visitsFor: (code: string) => Ticks;
  // The boxes whose last save failed, as "FR-cam"
  failed: Set<string>;
  onChange: (country: Country, mark: VisitMark, value: boolean) => void;
}) {
  return (
    <Table striped highlightOnHover aria-label={label}>
      <Table.Thead>
        <Table.Tr>
          <Table.Th scope="col">Country</Table.Th>
          {visitMarks.map((mark) => (
            <Table.Th key={mark} scope="col" ta="center" w="4.5rem">
              {markNames[mark]}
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
              {visitMarks
                .filter((mark) => failed.has(`${country.code}-${mark}`))
                .map((mark) => (
                  <Text
                    key={mark}
                    id={`wm-error-${country.code}-${mark}`}
                    component="span"
                    display="block"
                    size="xs"
                    c="var(--mantine-color-error)"
                  >
                    Couldn&apos;t save {failedWords(mark)}. Please try again.
                  </Text>
                ))}
            </Table.Th>
            {visitMarks.map((mark) => (
              <Table.Td key={mark}>
                <Group justify="center">
                  <Checkbox
                    size="md"
                    aria-label={tickLabel(mark, country.name)}
                    aria-describedby={
                      failed.has(`${country.code}-${mark}`)
                        ? `wm-error-${country.code}-${mark}`
                        : undefined
                    }
                    checked={visitsFor(country.code)[mark]}
                    onChange={(event) => {
                      onChange(country, mark, event.currentTarget.checked);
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
      initialVisits.map(({ code, cam, laura, camDrove }) => [
        code,
        { cam, laura, camDrove },
      ]),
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

  const visitsFor = (code: string) => visits[code] ?? noTicks;
  const count = (mark: VisitMark, list: readonly Country[]) =>
    list.filter(({ code }) => visitsFor(code)[mark]).length;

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
    mark: VisitMark,
    value: boolean,
  ) {
    const key = `${code}-${mark}`;
    const saveKey = savingKey(code, mark);
    // Leave the box enabled, so it keeps focus, but wait for one save to
    // finish before starting another for the same person
    if (saving.has(saveKey)) return;
    const before = visitsFor(code);
    // The other of Cam's ticks, which this change may move as well
    const linked = linkedMark(mark);
    const moved: VisitMark[] = linked ? [mark, linked] : [mark];
    const pick = (from: Ticks) =>
      Object.fromEntries(moved.map((m) => [m, from[m]])) as Partial<Ticks>;
    setKept((current) => new Set(current).add(code));
    setVisits((current) => ({
      ...current,
      [code]: withMark(current[code] ?? noTicks, mark, value),
    }));
    setSaving((current) => new Set(current).add(saveKey));
    setMessage("");
    setFailed((current) => {
      const next = new Set(current);
      next.delete(key);
      return next;
    });

    try {
      const saved = await setCountryVisited(code, mark, value);
      // Only the ticks this change can move, as a save for the other person
      // may be on its way
      setVisits((current) => ({
        ...current,
        [code]: { ...(current[code] ?? noTicks), ...pick(saved) },
      }));
      setMessage(savedMessage(mark, value, name, before));
    } catch {
      // Put back only those ticks too
      setVisits((current) => ({
        ...current,
        [code]: { ...(current[code] ?? noTicks), ...pick(before) },
      }));
      const what =
        mark === "camDrove"
          ? `Cam's driving in ${name}`
          : `${name} ${failedWords(mark)}`;
      setMessage(`Couldn't save ${what}. Please try again.`);
      setFailed((current) => new Set(current).add(key));
    } finally {
      setSaving((current) => {
        const next = new Set(current);
        next.delete(saveKey);
        return next;
      });
    }
  }

  const onChange = (country: Country, mark: VisitMark, value: boolean) => {
    void change(country, mark, value);
  };

  return (
    <Stack gap="md">
      <Text>
        Cam has been to {count("cam", countries)} countries, and driven in{" "}
        {count("camDrove", countries)}, and Laura has been to{" "}
        {count("laura", countries)}. Changes are saved as soon as you tick or
        untick a box. Ticking Cam drove ticks Cam too.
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
              // Without spaces, as Mantine builds the section's ids from it
              // and a space would split the label's id in two
              <Accordion.Item
                key={continent}
                value={continent.toLowerCase().replace(/ /g, "-")}
              >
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
