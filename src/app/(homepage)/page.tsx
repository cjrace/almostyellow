import { Title } from "@mantine/core";
import {
  IconDeviceGamepad2,
  IconMoodPuzzled,
  IconGlassCocktail,
  IconPaperclip,
  IconGlass,
  IconMovie,
  IconTool,
} from "@tabler/icons-react";
import Header from "@/components/header";
import Tile from "@/components/tile";
import styles from "@/styles/gradient.module.css";
import tiles from "@/styles/tiles.module.css";
import { siteUrl } from "@/routes";

// Tells search engines the name of the site
const structuredData = {
  "@context": "https://schema.org",
  "@type": "WebSite",
  name: "Almost Yellow",
  url: siteUrl,
};

export default function Home() {
  return (
    <>
      <script type="application/ld+json">
        {JSON.stringify(structuredData)}
      </script>
      <Header
        noCrumbs={true}
        title={<Title className={styles.gradient}>Almost Yellow</Title>}
      />

      <main id="main-content">
        <div className={tiles.grid}>
          <Tile
            href="/games"
            icon={<IconDeviceGamepad2 />}
            title="View our games"
            description="Cards, cow races, Uno and Irish Bingo"
            color="yellow"
            size="big"
          />
          <Tile
            href="/whiskyjournal"
            icon={<IconGlass />}
            title="Cam's whisky journal"
            description="Details, ratings and ponderings"
            color="orange"
            size="tall"
          />
          <Tile
            href="/films"
            icon={<IconMovie />}
            title="Cam's film list"
            description="Top 30 films and cult classics"
            color="violet"
          />
          <Tile
            href="/cocktails"
            icon={<IconGlassCocktail />}
            title="Cocktail time!"
            description="Our recipes"
            color="pink"
          />
          <Tile
            href="/decisionmaker"
            icon={<IconMoodPuzzled />}
            title="How we make decisions"
            description="When nobody can choose"
            color="teal"
            size="wide"
          />
          <Tile
            href="/tools"
            icon={<IconTool />}
            title="Tools"
            description="Small useful things"
            color="blue"
          />
          <Tile
            href="/admin"
            icon={<IconPaperclip />}
            title="Admin stuff"
            description="Sign in to manage"
            color="gray"
          />
        </div>
      </main>
    </>
  );
}
