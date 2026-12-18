import { Metadata } from "next";
import Header from "@/components/header";
import { Container, Title } from "@mantine/core";
import { WhiskyJournalAdd } from "@/components/whiskyjournaladd";
import { connection } from "next/server";
import { readWhiskySuggestions } from "@/services/whiskyjournal";
import { NO_SUGGESTIONS } from "@/whiskyjournal/suggestions";

export const metadata: Metadata = {
  title: "Add Whisky",
};

export default async function AddWhisky() {
  // Read on each request, so the suggestions include the latest whiskies
  await connection();
  // The form works without them, so a failed read, which the service logs,
  // shouldn't stop the page loading
  const suggestions = await readWhiskySuggestions().catch(() => NO_SUGGESTIONS);

  return (
    <>
      <Header
        noCrumbs={true}
        whiskyJournal={true}
        title={<Title>Add a new whisky</Title>}
      />

      <main id="main-content">
        <Container size="lg">
          <WhiskyJournalAdd suggestions={suggestions} />
        </Container>
      </main>
    </>
  );
}
