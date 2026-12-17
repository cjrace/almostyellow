import { Stack, Title } from "@mantine/core";
import { Metadata } from "next";
import Header from "@/components/header";
import Tile from "@/components/tile";
import { SignOutButton } from "@/components/SignOutButton";
import tiles from "@/styles/tiles.module.css";
import {
  IconShoppingCart,
  IconBeach,
  IconGlass,
  IconMovie,
} from "@tabler/icons-react";

export const metadata: Metadata = {
  title: "Admin",
};

const crumbitems = [
  { title: "Home", href: "/" },
  { title: "Admin", href: "" },
];

export default function Admin() {
  return (
    <>
      <Header crumbs={crumbitems} title={<Title>Admin</Title>} />

      <main id="main-content">
        <Stack gap="lg">
          <SignOutButton />

          <div className={tiles.grid}>
            <Tile
              href="/admin/chopinliszt"
              icon={<IconShoppingCart />}
              title="Chopin Liszt"
              description="Shared shopping lists"
              color="yellow"
              size="big"
            />
            <Tile
              href="/admin/holidays"
              icon={<IconBeach />}
              title="Our holidays!"
              description="Trips and plans"
              color="blue"
              size="wide"
            />
            <Tile
              href="/admin/whiskyjournal/add"
              icon={<IconGlass />}
              title="Add new whisky"
              description="Log a tasting"
              color="orange"
            />
            <Tile
              href="/admin/films/add"
              icon={<IconMovie />}
              title="Add new film"
              description="Add to the list"
              color="violet"
            />
          </div>
        </Stack>
      </main>
    </>
  );
}
