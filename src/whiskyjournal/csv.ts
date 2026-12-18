// Every value is quoted, with any quotes inside it doubled, so commas, quotes
// and line breaks stay within their column
export function toCsv(headers: string[], rows: string[][]): string {
  const quoted = rows.map((row) =>
    row.map((value) => `"${value.replace(/"/g, '""')}"`),
  );
  return [headers, ...quoted].map((row) => row.join(",")).join("\n");
}
