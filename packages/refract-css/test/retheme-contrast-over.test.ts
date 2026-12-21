// Step 191 (Q1056): `retheme` re-picks a `contrast` over several backgrounds as the build does: a new brand seed at runtime gives the same `on` as a child build with that seed.
import { describe, expect, it } from "vitest";
import { build } from "@theme-registry/refract/build";
import { contrast, ref } from "@theme-registry/refract";
import { css } from "../src/index.ts";
import { loadModule } from "./load-module.ts";

type R = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
const run = async (theme: R) => {
  const r = await build({ format: 2, ...theme } as never, { prefix: "df", adapters: ["css"] } as never, { adapters: { css } } as never);
  expect(r.messages.filter((m) => m.level === "error")).toEqual([]);
  return r.outputs["css"] as Record<string, string>;
};
const INKS = [ref("colors.white"), ref("colors.ink")];
const theme = (brand: string) => ({
  colors: {
    white: "#ffffff",
    ink: "#111111",
    brand: { ladder: brand },
    accent: { palette: "brand", base: 500, hover: 700, pressed: 800, on: contrast(["colors.accent", "colors.accent.hover", "colors.accent.pressed"], INKS) },
  },
});
/** The value a sheet gives a custom property (its last declaration). */
const valueOf = (sheet: string, name: string): string | undefined => [...sheet.matchAll(new RegExp(`${name}: ([^;]+);`, "g"))].pop()?.[1];

describe("retheme and contrast over several backgrounds (Q1056)", () => {
  // seeds at one lightness: `retheme` keeps the ladder's anchor from the build (ADR 0003 decision 9), so a child build matches it only at the seed's lightness (as the oracle in retheme.test.ts)
  for (const [from, to] of [["oklch(64% 0.15 255)", "oklch(64% 0.19 42)"], ["oklch(70% 0.17 145)", "oklch(70% 0.15 60)"]] as const) {
    it(`a runtime brand ${to} over a theme built with ${from} gives the child build's on`, async () => {
      const files = await run(theme(from));
      const m = await loadModule(files);
      const patch = (m["retheme"] as (s: R) => { css: string })({ colors: { brand: to } }).css;
      const want = valueOf((await run(theme(to)))["theme.css"]!, "--df-color-accent-on");
      expect(want).toBeDefined();
      expect(valueOf(patch, "--df-color-accent-on")).toBe(want);
    });
  }

  // a background from its own seed: moving only that seed re-picks (retheme's reads edge for `over`), in light and in dark
  const split = (ink: string) => ({
    colors: {
      white: "#ffffff",
      ink: "#111111",
      brand: { ladder: "oklch(64% 0.15 255)" },
      shade: { ladder: ink },
      accent: { base: [ref("colors.brand.500"), ref("colors.brand.300")], hover: [ref("colors.shade.900"), ref("colors.shade.100")], on: contrast(["colors.accent", "colors.accent.hover"], INKS) },
    },
  });
  it("moving only a background's seed re-picks in both modes, as a child build does", async () => {
    const from = split("oklch(64% 0.15 145)");
    const to = { colors: { shade: { base: "oklch(64% 0.15 30)" } } };
    const files = await run(from);
    const m = await loadModule(files);
    const patch = (m["retheme"] as (s: R) => { css: string })(to).css;
    expect(patch).toContain("--df-color-accent-on");
    const child = (await run({ ...from, colors: { ...from.colors, shade: { ladder: "oklch(64% 0.15 30)" } } }))["theme.css"]!;
    // every value retheme declares for the pick (default and per mode) is one the child build has
    const got = [...patch.matchAll(/--df-color-accent-on: ([^;]+);/g)].map((x) => x[1]);
    const want = [...child.matchAll(/--df-color-accent-on: ([^;]+);/g)].map((x) => x[1]);
    expect(got.length).toBeGreaterThan(0);
    for (const g of got) expect(want).toContain(g);
  });

  it("a literal candidate: retheme refuses with its message (a child theme), not a TypeError", async () => {
    const files = await run({ colors: { white: "#ffffff", brand: { ladder: "oklch(64% 0.15 255)" }, accent: { palette: "brand", base: 500, hover: 700, on: contrast(["colors.accent", "colors.accent.hover"], [ref("colors.white"), "#111111"]) } } });
    const m = await loadModule(files);
    expect(() => (m["retheme"] as (s: R) => unknown)({ colors: { brand: "oklch(64% 0.15 30)" } })).toThrow(/non-number argument: use a child theme/);
  });
});
