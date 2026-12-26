// A whisky matches a search when the text is in its name or its distillery,
// ignoring case
export function matchesSearch(
  whisky: { name: string; distillery: string },
  query: string,
): boolean {
  const text = query.trim().toLowerCase();
  return (
    whisky.name.toLowerCase().includes(text) ||
    whisky.distillery.toLowerCase().includes(text)
  );
}
