import { notFound } from "next/navigation";
import { readWhisky, readWhiskySuggestions } from "@/services/whiskyjournal";
import { WhiskyJournalEdit } from "@/components/whiskyjournaledit";
import { NO_SUGGESTIONS } from "@/whiskyjournal/suggestions";

interface Params {
  id: string;
}

export default async function WhiskyJournalEditServer({
  params,
}: {
  params: Params;
}) {
  const { id } = params;
  const [whisky, suggestions] = await Promise.all([
    readWhisky(id),
    // A failed read, which the service logs, shouldn't stop the page loading
    readWhiskySuggestions().catch(() => NO_SUGGESTIONS),
  ]);
  if (!whisky) notFound();

  return <WhiskyJournalEdit whiskyData={whisky} suggestions={suggestions} />;
}
