// `mergeByHead` (the print order's merge of the parts' lists) against the plain linear merge it replaced: the next item is the first list's whose head `head` puts before the others'.
import { describe, expect, it } from "vitest";
import { mergeByHead } from "@refractkit/css-print";

interface Item {
  readonly key: number;
  readonly name: string;
}
const head = (a: Item, b: Item): number => a.key - b.key;
const linear = (lists: readonly (readonly Item[])[]): Item[] => {
  const queues = lists.map((l) => [...l]);
  const out: Item[] = [];
  while (queues.some((q) => q.length > 0)) out.push(queues.filter((q) => q.length > 0).reduce((best, q) => (head(q[0]!, best[0]!) < 0 ? q : best)).shift()!);
  return out;
};
const lists = (...keys: number[][]): Item[][] => keys.map((list, l) => list.map((key, i) => ({ key, name: `${l}.${i}` })));
const names = (items: readonly Item[]): string[] => items.map((x) => x.name);

describe("mergeByHead", () => {
  it.each([
    ["no list", lists()],
    ["one list", lists([3, 1, 2])],
    ["lists of length 1", lists([5], [2], [9], [1], [7])],
    ["many lists", lists(...Array.from({ length: 23 }, (_, l) => Array.from({ length: (l % 5) + 1 }, (_x, i) => (l * 7 + i * 13) % 31)))],
    ["equal heads", lists([1, 1], [1, 1], [1], [0, 1], [1, 0])],
    ["lists not sorted under head", lists([9, 1, 8], [5, 2], [7, 0, 6, 3])],
  ])("merges %s as the linear merge does", (_, all) => {
    expect(names(mergeByHead(all, head))).toEqual(names(linear(all)));
  });
  it("and so for many drawn lists", () => {
    let seed = 7;
    const next = (n: number): number => (seed = (seed * 16807) % 2147483647) % n;
    for (let run = 0; run < 500; run++) {
      const all = lists(...Array.from({ length: next(9) }, () => Array.from({ length: next(6) + 1 }, () => next(4))));
      expect(names(mergeByHead(all, head))).toEqual(names(linear(all)));
    }
  });
});
