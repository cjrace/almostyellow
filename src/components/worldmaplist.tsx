"use client";

import { useState } from "react";
import {
  Accordion,
  Group,
  SimpleGrid,
  Stack,
  Text,
  TextInput,
  Title,
} from "@mantine/core";
import { IconSearch } from "@tabler/icons-react";
import styles from "@/styles/worldmap.module.css";
import { continents, countries } from "@/worldmap/countries";
import {
  statusOf,
  travellerNames,
  visitedInView,
  whoHasBeen,
  type CountryVisits,
  type MapView,
  type VisitStatus,
} from "@/worldmap/visits";

// The map's countries in words, grouped by continent, for anyone who can't
// rely on the colours and for answering "has Laura been to ...?"

const shortLabels: Record<Exclude<VisitStatus, "none">, string> = {
  both: "Both",
  cam: "Cam",
  laura: "Laura",
};

// Who has been, as a small swatch in the map's colour and a word, so it never
// depends on the colour alone
function Who({ status }: { status: VisitStatus }) {
  if (status === "none") {
    return (
      <Text span size="xs" c="dimmed">
        Not yet
      </Text>
    );
  }
  return (
    <Group gap={4} wrap="nowrap" component="span">
      <span className={styles.dot} data-status={status} aria-hidden />
      <Text span size="xs" c="dimmed">
        {shortLabels[status]}
      </Text>
    </Group>
  );
}

// Ignores case and accents, so "aland" finds Åland Islands
function simplify(text: string) {
  return text
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toLowerCase()
    .trim();
}

interface Row {
  code: string;
  name: string;
  status: VisitStatus;
}

function CountryRows({ rows, showWho }: { rows: Row[]; showWho: boolean }) {
  return (
    <SimpleGrid
      component="ul"
      cols={{ base: 2, sm: 3, md: 4 }}
      spacing="md"
      verticalSpacing={6}
      m={0}
      p={0}
      className={styles.rows}
    >
      {rows.map((row) => (
        <li key={row.code}>
          <Group gap={6} wrap="wrap" align="baseline">
            <Text size="sm">{row.name}</Text>
            {showWho ? <Who status={row.status} /> : null}
          </Group>
        </li>
      ))}
    </SimpleGrid>
  );
}

export default function WorldMapList({
  visits,
  view,
}: {
  visits: CountryVisits[];
  view: MapView;
}) {
  const [query, setQuery] = useState("");
  // Sections people have closed, so the rest stay open as the view changes
  const [closed, setClosed] = useState<string[]>([]);

  const statuses = new Map(
    visits.map((visit) => [visit.code, statusOf(visit)]),
  );
  const shown = new Set(
    visits
      .filter((visit) => visitedInView(visit, view))
      .map((visit) => visit.code),
  );
  const rowFor = ({ code, name }: { code: string; name: string }): Row => ({
    code,
    name,
    status: statuses.get(code) ?? "none",
  });

  const sections = continents
    .map((continent) => {
      const all = countries.filter((c) => c.continent === continent);
      return {
        continent,
        // Without spaces, as Mantine puts it in the sections' ids
        key: continent.toLowerCase().replace(/ /g, "-"),
        total: all.length,
        rows: all.filter((c) => shown.has(c.code)).map(rowFor),
      };
    })
    .filter((section) => section.rows.length > 0);
  const open = sections
    .map((section) => section.key)
    .filter((key) => !closed.includes(key));

  // A search looks through every country, so it can say nobody has been too
  const search = simplify(query);
  const matches = search
    ? countries.filter((c) => simplify(c.name).includes(search)).map(rowFor)
    : [];

  return (
    <Stack gap="md">
      <Title order={2} size="h3">
        {view === "combined"
          ? "The countries we've been to"
          : `${travellerNames[view]}'s countries`}
      </Title>

      <TextInput
        label="Find a country"
        leftSection={<IconSearch size={16} />}
        value={query}
        onChange={(event) => {
          setQuery(event.currentTarget.value);
        }}
        maw="24rem"
        type="search"
      />

      <Text role="status" size="sm" c="dimmed">
        {search
          ? `${String(matches.length)} ${matches.length === 1 ? "country matches" : "countries match"}`
          : ""}
      </Text>

      {search ? (
        <Stack gap={6} component="ul" m={0} p={0} className={styles.rows}>
          {matches.map((row) => (
            <li key={row.code}>
              <Text size="sm">
                <Text span fw={700} inherit>
                  {row.name}
                </Text>
                {`: ${whoHasBeen(row.status)}`}
              </Text>
            </li>
          ))}
        </Stack>
      ) : sections.length > 0 ? (
        <Accordion
          multiple
          order={3}
          variant="separated"
          value={open}
          onChange={(value) => {
            setClosed(
              sections
                .map((section) => section.key)
                .filter((key) => !value.includes(key)),
            );
          }}
        >
          {sections.map(({ continent, key, total, rows }) => (
            <Accordion.Item key={key} value={key}>
              <Accordion.Control>
                {continent}{" "}
                <Text span size="sm" c="dimmed">
                  ({rows.length} of {total})
                </Text>
              </Accordion.Control>
              <Accordion.Panel>
                <CountryRows rows={rows} showWho={view === "combined"} />
              </Accordion.Panel>
            </Accordion.Item>
          ))}
        </Accordion>
      ) : (
        <Text size="sm" c="dimmed">
          None yet
        </Text>
      )}
    </Stack>
  );
}
