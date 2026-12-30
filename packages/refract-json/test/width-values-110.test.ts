// Step 110 (M2.1.T3.S2b): a responsive entry's value is the token's at that width. `follow` at md reads gap at md (24, not gap's base 16); `echo`, a plain reference to gap with no `at` of its own,
// prints gap's widths (core's `via` entries), naming the breakpoints.
import { expect, it } from "vitest";
import { build } from "@refractkit/core/build";
import { json } from "../src/index.ts";

it("prints follow at md as gap at md, and echo's widths from gap", async () => {
  const theme = {
    format: 2,
    breakpoints: { sm: 640, md: 768, lg: 1024 },
    layout: { spacing: { gap: { base: 16, at: { sm: 20, md: 24 } }, follow: { base: 4, at: { md: { ref: "layout.spacing.gap" } } }, echo: { ref: "layout.spacing.gap" }, plain: 8 } },
  };
  const r = await build(theme as never, { prefix: "df", adapters: ["json"] } as never, { adapters: { json } });
  expect(r.messages.filter((m) => m.level === "error")).toEqual([]);
  const tokens = JSON.parse(r.outputs["json"]!["theme.json"] as string).tokens;
  expect(tokens["layout.spacing.follow"]).toEqual({ value: { value: 4, unit: "px" }, responsive: [{ condition: { at: { min: "md" } }, value: { value: 24, unit: "px" } }] });
  expect(tokens["layout.spacing.echo"]).toEqual({
    value: { value: 16, unit: "px" },
    responsive: [{ condition: { at: { min: "sm" } }, value: { value: 20, unit: "px" } }, { condition: { at: { min: "md" } }, value: { value: 24, unit: "px" } }],
  });
  expect(tokens["layout.spacing.plain"]).toEqual({ value: { value: 8, unit: "px" } });
});

// Step 110b: mode x width through a reference, and the order of `responsive` (wide to narrow, the last that holds wins).
it("prints the combination for an entry that reads a token with a mode value, and lists responsive wide to narrow", async () => {
  const theme = {
    format: 2,
    modes: { density: ["cozy", "compact"] },
    breakpoints: { sm: 640, md: 768, lg: 1024 },
    layout: {
      spacing: {
        gap: { base: 16, at: { md: 24 } },
        mg: { base: 16, at: { md: 24 }, modes: { density: { compact: 8 } } },
        mf: { base: 1, at: { md: { ref: "layout.spacing.mg" } } },
        t: { base: { ref: "layout.spacing.gap" }, at: { lg: 99 } },
      },
    },
  };
  const r = await build(theme as never, { prefix: "df", adapters: [{ use: "json", modes: true }] } as never, { adapters: { json } });
  expect(r.messages.filter((m) => m.level === "error")).toEqual([]);
  const tokens = JSON.parse(r.outputs["json"]!["theme.json"] as string).tokens;
  const px = (v: number) => ({ value: v, unit: "px" });
  // the entry as written (its value at the defaults), then one per combination (a mode entry holds over it: more mode keys)
  expect(tokens["layout.spacing.mf"].responsive).toEqual([
    { condition: { at: { min: "md" } }, value: px(24) },
    { condition: { mode: { density: "cozy" }, at: { min: "md" } }, value: px(24) },
    { condition: { mode: { density: "compact" }, at: { min: "md" } }, value: px(8) },
  ]);
  expect(tokens["layout.spacing.t"].responsive).toEqual([
    { condition: { at: { min: "md", max: "lg" } }, value: px(24) },
    { condition: { at: { min: "lg" } }, value: px(99) },
  ]);
});

// A width inside a mode, in a theme with a brand: the step's value there is the one with the most modes and the narrowest width, so the wider entry said for every brand must not win over it.
it("a scale step in a theme with brands has its seed's width inside a mode", async () => {
  const theme = {
    format: 2,
    modes: { density: ["roomy", "compact"] },
    breakpoints: { md: 768, lg: 1024 },
    layout: { gutters: { base: 10, at: { md: 12 }, scale: { ratio: 1.25 }, modes: { density: { compact: { base: 8, scale: { ratio: 1.1 }, at: { lg: 9 } } } } } },
    brands: { acme: { layout: { gutters: { base: 11 } } } },
  };
  const r = await build(theme as never, { prefix: "df", adapters: [{ use: "json", modes: true }] } as never, { adapters: { json } });
  expect(r.messages.filter((m) => m.level === "error")).toEqual([]);
  const list = JSON.parse(r.outputs["json"]!["theme.json"] as string).tokens["layout.gutters.sm"].responsive as { condition: { mode?: Record<string, string>; at: { min?: string } }; value: { value: number } }[];
  const at = (modes: Record<string, string>, held: string[]): number => {
    const keys = (x: (typeof list)[number]): number => Object.keys(x.condition.mode ?? {}).length;
    const holds = list.filter((x) => held.includes(x.condition.at.min ?? "") && Object.entries(x.condition.mode ?? {}).every(([m, v]) => modes[m] === v));
    return holds.reduce((a, x) => (keys(x) >= keys(a) ? x : a)).value.value;
  };
  for (const brand of ["default", "acme"]) {
    expect(at({ density: "compact", brand }, ["md"])).toBe(7);
    expect(at({ density: "compact", brand }, ["md", "lg"])).toBe(8);
    expect(at({ density: "roomy", brand }, ["md", "lg"])).toBe(10);
  }
});
