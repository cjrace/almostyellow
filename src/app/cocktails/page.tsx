import Cocktails from "@/components/cocktails";
import BackToTop from "@/components/backtotop";
import { pageMetadata } from "@/metadata";
import { connection } from "next/server";
import { readCocktails } from "@/services/cocktails";
import Header from "@/components/header";
import { Container, Title } from "@mantine/core";

export const metadata = pageMetadata(
  "Cocktails",
  "Our selection of cocktail recipes.",
);

export default async function CocktailsPage() {
  // Read the recipes on each request, so changes show without a rebuild
  await connection();
  const cocktails = await readCocktails();

  return (
    <>
      <Header homeOnly title={<Title>Cocktails</Title>} />

      <main id="main-content">
        <Container size="lg">
          <Cocktails cocktails={cocktails} />
          <BackToTop />
        </Container>
      </main>
    </>
  );
}
