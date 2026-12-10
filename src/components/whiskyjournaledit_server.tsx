import { notFound } from "next/navigation";
import { readWhisky, readWhiskySuggestions } from "@/services/whiskyjournal";
import { WhiskyJournalEdit } from "@/components/whiskyjournaledit";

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
    readWhiskySuggestions(),
  ]);
  if (!whisky) notFound();

  return <WhiskyJournalEdit whiskyData={whisky} suggestions={suggestions} />;
}
