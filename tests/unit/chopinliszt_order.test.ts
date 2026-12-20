import { describe, expect, it } from "vitest";
import { orderForMove, renumber } from "@/chopinliszt/order";

describe("orderForMove", () => {
  const orders = [10, 20, 30, 40];

  it("puts an item moved up between its new neighbours", () => {
    expect(orderForMove(orders, 2, 1)).toBe(15);
  });

  it("puts an item moved down between its new neighbours", () => {
    expect(orderForMove(orders, 0, 2)).toBe(35);
  });

  it("puts an item moved to the top before the first", () => {
    expect(orderForMove(orders, 3, 0)).toBe(9);
  });

  it("puts an item moved to the bottom after the last", () => {
    expect(orderForMove(orders, 0, 3)).toBe(41);
  });

  it("keeps the order of the only item", () => {
    expect(orderForMove([10], 0, 0)).toBe(10);
  });

  it("returns null when the neighbours share an order", () => {
    expect(orderForMove([10, 10, 30], 2, 1)).toBeNull();
  });

  it("runs out of room after repeated moves between the same two items", () => {
    // Orders start as the time in milliseconds
    const list = [1_800_000_000_000, 1_800_000_000_001, 1_800_000_000_002];
    let moves = 0;
    for (;;) {
      // Move the last item up between the first two
      const order = orderForMove(list, 2, 1);
      if (order === null) break;
      list.splice(2, 1);
      list.splice(1, 0, order);
      list.sort((a, b) => a - b);
      moves += 1;
    }
    expect(moves).toBeGreaterThan(5);
  });
});

describe("renumber", () => {
  it("numbers the items one apart from the lowest order, in the order given", () => {
    expect(renumber([30, 10, 10, 20])).toEqual([10, 11, 12, 13]);
  });
});
