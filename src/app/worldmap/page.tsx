import { pageMetadata } from "@/metadata";
import Header from "@/components/header";
import ButtonLink from "@/components/buttonlink";
import WorldMap, { type MapRegion } from "@/components/worldmap";
import WorldMapShapes from "@/components/worldmapshapes";
import {
  Container,
  Group,
  SimpleGrid,
  Stack,
  Text,
  Title,
  VisuallyHidden,
} from "@mantine/core";
import { IconPencil } from "@tabler/icons-react";
import { connection } from "next/server";
import { getSession } from "@/auth";
import { readVisitedCountries } from "@/services/worldmap";
import { regions } from "@/worldmap/shapes";
import { statusOf, visitTotals } from "@/worldmap/visits";

export const metadata = pageMetadata(
  "World map",
  "The countries Cam and Laura have been to, on a world map.",
);

const crumbitems = [
  { title: "Home", href: "/" },
  { title: "World map", href: "" },
];

function Stat({ value, label }: { value: string; label: string }) {
  return (
    <Stack gap={2}>
      <Text fz={{ base: "xl", sm: "1.75rem" }} fw={700} lh={1.1}>
        {value}
      </Text>
      <Text size="sm" c="dimmed">
        {label}
      </Text>
    </Stack>
  );
}

export default async function WorldMapPage() {
  // Read the countries on each request, so changes show without a rebuild
  await connection();
  const [visits, session] = await Promise.all([
    readVisitedCountries(),
    getSession(),
  ]);
  const statuses = Object.fromEntries(
    visits.map((visit) => [visit.code, statusOf(visit)]),
  );
  const totals = visitTotals(visits);

  // The world leaves out Antarctica, unless someone has been
  const mapRegions: MapRegion[] = [
    {
      value: "world",
      label: "World",
      viewBox: "AQ" in statuses ? regions.globe : regions.world,
    },
    { value: "africa", label: "Africa", viewBox: regions.africa },
    { value: "asia", label: "Asia", viewBox: regions.asia },
    { value: "europe", label: "Europe", viewBox: regions.europe },
    {
      value: "north-america",
      label: "North America",
      viewBox: regions.northAmerica,
    },
    { value: "oceania", label: "Oceania", viewBox: regions.oceania },
    {
      value: "south-america",
      label: "South America",
      viewBox: regions.southAmerica,
    },
  ];

  return (
    <>
      <Header crumbs={crumbitems} />

      <main id="main-content">
        <Container size="lg">
          {/* The numbers people come for, before the map, beside the title
              on wider screens to leave room for the map */}
          <Group justify="space-between" align="end" gap="sm" mb="md">
            <Title fz={{ base: "h2", sm: "h1" }}>Where we&apos;ve been</Title>
            <VisuallyHidden>
              {`We have been to ${String(totals.countries)} countries: Cam to ${String(totals.cam)} and Laura to ${String(totals.laura)}, ${String(totals.both)} of them both, across ${String(totals.continents)} of the ${String(totals.allContinents)} continents.`}
            </VisuallyHidden>
            <SimpleGrid
              cols={4}
              spacing="lg"
              aria-hidden
              data-testid="wm-totals"
            >
              <Stat value={String(totals.countries)} label="countries" />
              <Stat value={String(totals.cam)} label="Cam" />
              <Stat value={String(totals.laura)} label="Laura" />
              <Stat
                value={`${String(totals.continents)} of ${String(totals.allContinents)}`}
                label="continents"
              />
            </SimpleGrid>
          </Group>

          <WorldMap visits={visits} regions={mapRegions}>
            <WorldMapShapes
              statuses={statuses}
              drove={
                new Set(
                  visits
                    .filter((visit) => visit.camDrove)
                    .map((visit) => visit.code),
                )
              }
            />
          </WorldMap>

          {/* Only Cam and Laura can change the countries */}
          {session ? (
            <Group justify="center" mt="xl">
              <ButtonLink
                variant="subtle"
                size="compact-sm"
                leftSection={<IconPencil size={16} />}
                href="/admin/worldmap"
              >
                Update countries
              </ButtonLink>
            </Group>
          ) : null}
        </Container>
      </main>
    </>
  );
}
