import { Title } from "@mantine/core";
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
  IconWorld,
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
    <div className={tiles.screen}>
      <Header crumbs={crumbitems} title={<Title>Admin</Title>} />

      <main id="main-content">
        <div className={tiles.grid}>
          <Tile
            href="/admin/chopinliszt"
            icon={<IconShoppingCart />}
            title="Chopin Liszt"
            color="yellow"
            size="big"
          />
          <Tile
            href="/admin/holidays"
            icon={<IconBeach />}
            title="Our holidays!"
            color="blue"
          />
          <Tile
            href="/admin/worldmap"
            icon={<IconWorld />}
            title="Update the world map"
            color="green"
          />
          <Tile
            href="/admin/whiskyjournal/add"
            icon={<IconGlass />}
            title="Add new whisky"
            color="orange"
          />
          <Tile
            href="/admin/films/add"
            icon={<IconMovie />}
            title="Add new film"
            color="violet"
          />
        </div>

        <SignOutButton />
      </main>
    </div>
  );
}
