// Step 276 (R31): `ladder: [light, dark]` prints every step in the light block and the dark block of theme.css; a ladder under `modes` and a ladder from a reference print the same.
import { describe, expect, it } from "vitest";
import { build } from "@refractkit/core/build";
import { css } from "../src/index.ts";

type R = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
const STEPS = [50, 100, 200, 300, 400, 500, 600, 700, 800, 900, 950];
const run = async (colors: R): Promise<string> => {
  const r = await build({ format: 2, modes: { theme: ["light", "dark"] }, colors } as never, { prefix: "df", adapters: ["css"] } as never, { adapters: { css } });
  expect(r.messages.filter((m) => m.level === "error").map((m) => `${m.path}: ${m.problem}`)).toEqual([]);
  return r.outputs["css"]!["theme.css"] as string;
};
/** The declarations of each block that holds the variable, by selector text. */
const blocks = (file: string, name: string): string[] => [...file.matchAll(new RegExp(`--df-color-${name}: ([^;]+);`, "g"))].map((m) => m[1]!);

describe("a ladder per mode in the CSS (R31, R28)", () => {
  it("ladder: [light, dark] prints each step once for light and once for dark, the dark ones from the dark seed", async () => {
    const file = await run({ p: { ladder: ["#6d28d9", "#a78bfa"] } });
    for (const l of STEPS) {
      const v = blocks(file, `p-${l}`);
      expect(v.length, `p-${l}`).toBeGreaterThanOrEqual(2);
      expect(new Set(v).size, `p-${l}`).toBe(2);
    }
    expect(file).toContain("prefers-color-scheme: dark");
    expect(file).toContain('[data-df-theme="dark"]');
  });
  it("the pair, a ladder under modes and the long form print the same CSS", async () => {
    const pair = await run({ p: { ladder: ["#6d28d9", "#a78bfa"] } });
    const modes = await run({ p: { ladder: "#6d28d9", modes: { theme: { dark: { ladder: "#a78bfa" } } } } });
    const long = await run({ p: { base: ["#6d28d9", "#a78bfa"], ladder: true } });
    expect(modes).toBe(pair);
    expect(long).toBe(pair);
  });
  it("harmony on a pair prints the member's steps in both blocks", async () => {
    const file = await run({ p: { ladder: ["#6d28d9", "#a78bfa"], harmony: "complement" } });
    for (const l of STEPS) expect(new Set(blocks(file, `p-complement-${l}`)).size, `p-complement-${l}`).toBe(2);
  });
  it("a ladder from a reference or a function of one follows the dark cell", async () => {
    const file = await run({ p: { ladder: ["#6d28d9", "#a78bfa"] }, s: { ladder: { ref: "colors.p", modifiers: [{ adjust: { c: 0.3 } }] } }, r: { ladder: { ref: "colors.p" } } });
    for (const l of STEPS) {
      expect(new Set(blocks(file, `s-${l}`)).size, `s-${l}`).toBe(2);
      expect(blocks(file, `r-${l}`), `r-${l}`).toEqual(blocks(file, `p-${l}`));
    }
  });
});
