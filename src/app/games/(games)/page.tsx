import { SimpleGrid, Stack, Title } from "@mantine/core";
import { pageMetadata } from "@/metadata";
import Header from "@/components/header";
import GamesCard from "@/components/gamescard";
import layout from "@/styles/cardgame.module.css";
import cards from "@/styles/cards.module.css";

export const metadata = pageMetadata(
  "Games",
  "Our collection of online games.",
);

const crumbitems = [
  { title: "Home", href: "/" },
  { title: "Games", href: "" },
];

export default function Games() {
  return (
    <div className={layout.screen}>
      <Header crumbs={crumbitems} title={<Title>Our games</Title>} />

      <Stack component="main" id="main-content" gap="md">
        <SimpleGrid
          cols={{ base: 1, md: 2, lg: 3 }}
          spacing="sm"
          className={cards.fill}
        >
          <GamesCard
            imagePath="/images/almo-border.png"
            title="Boom Boom Pirate"
            description="... ... BOOM!"
            link="/games/boomboompirate"
          />
          <GamesCard
            imagePath="/images/almo-border.png"
            title="Cow race"
            description="Pick your cows, pick the distance and watch them run. Who will be first past the post?"
            link="/games/cowrace"
          />
          <GamesCard
            imagePath="/images/almo-border.png"
            title="Irish Bingo"
            description="Be the first to flip all your cards and shout 'Bingo!' before anyone else. Are you feeling lucky?"
            link="/games/irishbingo"
          />
          <GamesCard
            imagePath="/images/almo-border.png"
            title="Quiz buzzer"
            description="Join a room and buzz in with friends."
            link="/games/buzzer"
            experimental
          />
          <GamesCard
            imagePath="/images/almo-border.png"
            title="Red or Black v1"
            description="Red or black? Simple but deadly. A Ben Palmer original."
            link="/games/redorblack"
          />
          <GamesCard
            imagePath="/images/almo-border.png"
            title="Snakes and Ladders"
            description="Climb ladders, avoid snakes, and race your way to the trophy. Who will get there first?"
            link="/games/snakesandladders"
          />
          <GamesCard
            imagePath="/images/almo-border.png"
            title="Suits"
            description="Pick your suit and reap the consequences. Another Ben Palmer special."
            link="/games/suits"
          />
          <GamesCard
            imagePath="/images/almo-border.png"
            title="Uno"
            description="Play Uno online with friends in a private room."
            link="/games/uno"
          />
          <GamesCard
            imagePath="/images/almo-border.png"
            title="Uno tracker"
            description="The whims of the Uno gods, faithfully recorded: lifetime wins, records and trends."
            link="/games/uno-tracker"
          />
        </SimpleGrid>
      </Stack>
    </div>
  );
}
