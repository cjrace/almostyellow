import { pageMetadata } from "@/metadata";
import Header from "@/components/header";
import ButtonLink from "@/components/buttonlink";
import WorldMap, { type MapRegion } from "@/components/worldmap";
import WorldMapShapes from "@/components/worldmapshapes";
import { Container, Group, Title } from "@mantine/core";
import { IconPencil } from "@tabler/icons-react";
import { connection } from "next/server";
import { readVisitedCountries } from "@/services/worldmap";
import { regions } from "@/worldmap/shapes";
import { statusOf } from "@/worldmap/visits";

export const metadata = pageMetadata(
  "World map",
  "The countries Cam and Laura have been to, on a world map.",
);

const crumbitems = [
  { title: "Home", href: "/" },
  { title: "World map", href: "" },
];

const mapRegions: MapRegion[] = [
  {
    value: "world",
    label: "World",
    viewBox: regions.world,
    marker: 12,
  },
  {
    value: "europe",
    label: "Europe",
    viewBox: regions.europe,
    marker: 3.5,
  },
];

export default async function WorldMapPage() {
  // Read the countries on each request, so changes show without a rebuild
  await connection();
  const visits = await readVisitedCountries();
  const statuses = Object.fromEntries(
    visits.map((visit) => [visit.code, statusOf(visit)]),
  );

  return (
    <>
      <Header crumbs={crumbitems} />

      <main id="main-content">
        <Container size="lg">
          <Title fz={{ base: "h2", sm: "h1" }} mb="sm">
            Where we&apos;ve been
          </Title>

          <WorldMap visits={visits} regions={mapRegions}>
            <WorldMapShapes statuses={statuses} />
          </WorldMap>

          <Group justify="center" mt="xl">
            <ButtonLink
              leftSection={<IconPencil />}
              variant="default"
              href="/admin/worldmap"
            >
              Update countries
            </ButtonLink>
          </Group>
        </Container>
      </main>
    </>
  );
}
