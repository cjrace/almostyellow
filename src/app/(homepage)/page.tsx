import { Title } from "@mantine/core";
import {
  IconDeviceGamepad2,
  IconMoodPuzzled,
  IconGlassCocktail,
  IconPaperclip,
  IconGlass,
  IconMovie,
  IconTool,
  IconWorld,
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
    <div className={tiles.screen}>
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
            description="Card games, cow races, Uno and Irish Bingo"
            color="yellow"
            size="big"
          />
          <Tile
            href="/whiskyjournal"
            icon={<IconGlass />}
            title="Cam's whisky journal"
            description="Tasty, very tasty and dangerously tasty"
            color="orange"
            size="tall"
          />
          <Tile
            href="/films"
            icon={<IconMovie />}
            title="Cam's film list"
            description="Top 30 films, plus classics recommended to Cam"
            color="violet"
          />
          <Tile
            href="/cocktails"
            icon={<IconGlassCocktail />}
            title="Cocktail time!"
            description="Cuba Libre doesn't count"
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
            href="/worldmap"
            icon={<IconWorld />}
            title="Where we've been"
            description="The countries we've visited"
            color="green"
            size="big"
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
            description="Only for cool kids"
            color="gray"
          />
        </div>
      </main>
    </div>
  );
}
