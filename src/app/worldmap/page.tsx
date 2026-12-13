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
import { isMapView, statusOf } from "@/worldmap/visits";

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
    stripe: 14,
    marker: 12,
  },
  {
    value: "europe",
    label: "Europe",
    viewBox: regions.europe,
    stripe: 4,
    marker: 3.5,
  },
];

export default async function WorldMapPage(props: {
  searchParams: Promise<{ view?: string | string[] }>;
}) {
  // Read the countries on each request, so changes show without a rebuild
  await connection();
  const [visits, searchParams] = await Promise.all([
    readVisitedCountries(),
    props.searchParams,
  ]);
  const view = isMapView(searchParams.view) ? searchParams.view : "combined";
  const statuses = Object.fromEntries(
    visits.map((visit) => [visit.code, statusOf(visit)]),
  );

  return (
    <>
      <Header crumbs={crumbitems} />

      <main id="main-content">
        <Container size="lg">
          <Group justify="space-between" mb="lg">
            <Title>Where we&apos;ve been</Title>
            <ButtonLink
              leftSection={<IconPencil />}
              variant="default"
              href="/admin/worldmap"
            >
              Update countries
            </ButtonLink>
          </Group>

          <WorldMap visits={visits} initialView={view} regions={mapRegions}>
            <WorldMapShapes statuses={statuses} />
          </WorldMap>
        </Container>
      </main>
    </>
  );
}
