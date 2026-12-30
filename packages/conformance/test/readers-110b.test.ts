// Step 110b: the JSON reader takes the entry that holds by core's stated order (the most mode keys, then the last printed: wide to narrow), not a rule of its own.
import { describe, expect, it } from "vitest";
import { readJson, scalar } from "../src/readers.ts";
import type { ReadEnv } from "../src/index.ts";

const px = (v: number) => ({ value: v, unit: "px" });
const doc = {
  rootSize: 16,
  registry: { breakpoints: [{ name: "md", px: 768 }, { name: "lg", px: 1024 }] },
  tokens: {
    "layout.t": {
      value: px(16),
      // wide to narrow: md and up is 24, lg and up 99, and under lg a combination is 5
      responsive: [{ condition: { at: { min: "md" } }, value: px(24) }, { condition: { at: { min: "lg" } }, value: px(99) }, { condition: { mode: { density: "compact" }, at: { min: "md" } }, value: px(5) }],
    },
  },
};
const env = (min: number): ReadEnv => ({ prefix: "x", rootSize: 16, variableName: (p) => p, kinds: { "layout.t": "length" }, modes: { density: { values: ["cozy", "compact"], default: "cozy" } }, when: { kind: "at", min, unit: "px" } });
const at = (min: number, combo: Record<string, string> = {}): unknown => (readJson({ "theme.json": JSON.stringify(doc) }, env(min)).value("layout.t", combo) as { value?: number } | undefined)?.value;

describe("readJson at a width", () => {
  it("the last printed entry that holds wins, and one with more mode keys beats it", () => {
    expect([at(700), at(800), at(1100)]).toEqual([16, 24, 99]);
    expect([at(800, { density: "compact" }), at(1100, { density: "compact" })]).toEqual([5, 5]);
  });
});

it("scalar reads a whole number of the kind `integer` as a number, as the model holds it", () => {
  expect(scalar("integer", "10")).toEqual({ type: "number", value: 10 });
  expect(scalar("integer", "auto")).toEqual({ type: "text", text: "auto" });
});
