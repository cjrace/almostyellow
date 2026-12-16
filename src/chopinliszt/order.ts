// Items are listed by a numeric order field. Moving an item gives it a value
// between its new neighbours, so only that item is written.

// The order for the item at `from` once moved to `to`, given the orders of the
// items in the order they are shown. Returns null when no number fits between
// the new neighbours, as happens after many moves between the same two items,
// or when they share a value; renumber the list then.
export function orderForMove(
  orders: readonly number[],
  from: number,
  to: number,
): number | null {
  const others = orders.filter((_, index) => index !== from);
  const before = to > 0 ? others.at(to - 1) : undefined;
  const after = others.at(to);
  if (after === undefined) {
    return before === undefined ? (orders.at(from) ?? null) : before + 1;
  }
  if (before === undefined) return after - 1;
  const between = before + (after - before) / 2;
  return between > before && between < after ? between : null;
}

// New orders, one apart from the lowest current value, for items already
// listed in the order they should be shown. Items added later are given the
// time in milliseconds, so they still go after these.
export function renumber(orders: readonly number[]): number[] {
  const start = Math.min(...orders);
  return orders.map((_, index) => start + index);
}
