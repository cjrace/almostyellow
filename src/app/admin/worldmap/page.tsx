import { Metadata } from "next";
import { connection } from "next/server";
import { Container, Group, Title } from "@mantine/core";
import { IconWorld } from "@tabler/icons-react";
import Header from "@/components/header";
import ButtonLink from "@/components/buttonlink";
import WorldMapEditor from "@/components/worldmapeditor";
import { readVisitedCountries } from "@/services/worldmap";

export const metadata: Metadata = {
  title: "Update the world map",
};

const crumbitems = [
  { title: "Home", href: "/" },
  { title: "Admin", href: "/admin/" },
  { title: "World map", href: "" },
];

export default async function WorldMapAdminPage() {
  await connection();
  const visits = await readVisitedCountries();

  return (
    <>
      <Header crumbs={crumbitems} />

      <main id="main-content">
        <Container size="sm">
          <Group justify="space-between" mb="lg">
            <Title>Countries we&apos;ve been to</Title>
            <ButtonLink
              leftSection={<IconWorld />}
              variant="default"
              href="/worldmap"
            >
              View the map
            </ButtonLink>
          </Group>

          <WorldMapEditor visits={visits} />
        </Container>
      </main>
    </>
  );
}
