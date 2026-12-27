// A brand that re-seeds a palette with a [light, dark] pair keeps the palette's settings (its ladder, its harmony), as a single colour does:
// the steps are placed around the brand's seeds and a member clipped to sRGB only under the brand gets its note.
import { describe, expect, it } from "vitest";
import { build } from "@refractkit/core/build";
import { css } from "../src/index.ts";

type R = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
const run = async (theme: R) => build({ format: 2, ...theme } as never, { prefix: "bp", adapters: [{ use: "css" }] } as never, { adapters: { css } } as never);
const sheetOf = (r: R): string => ((r.outputs["css"] ?? {}) as Record<string, string>)["theme.css"] ?? "";
const L = (s: string | undefined): number => Number(/oklch\(([\d.]+)/.exec(s ?? "")?.[1]);
/** The ocean brand's [light, dark] value of a token, from the block that pairs them. */
const ocean = (text: string, name: string): [number, number] => {
  const all = [...text.matchAll(new RegExp(`--bp-color-${name}: var\\(--bp-theme-light, (oklch\\([^)]+\\))\\) var\\(--bp-theme-dark, (oklch\\([^)]+\\))\\);`, "g"))];
  const m = all[all.length - 1]!; // the brand's block comes after the theme's
  return [L(m[1]), L(m[2])];
};
const theme = { modes: { theme: ["light", "dark"] }, colors: { brand: { ladder: ["#0d9488", "#5eead4"], harmony: "complement" } }, brands: { ocean: { colors: { brand: ["#0369a1", "#7dd3fc"] } } } };

describe("a brand that re-seeds a palette with a pair", () => {
  it("places the steps around the brand's seeds, in both modes, for the palette and its member", async () => {
    const r = await run(theme);
    expect(r.messages.filter((m: R) => m.level === "error")).toEqual([]);
    const text = sheetOf(r);
    for (const name of ["brand", "brand-complement"]) {
      const [l5, d5] = ocean(text, `${name}-500`);
      const [l6, d6] = ocean(text, `${name}-600`);
      const [l4, d4] = ocean(text, `${name}-400`);
      expect(l6, `${name} light 600 below 500`).toBeLessThan(l5);
      expect(l4, `${name} light 400 above 500`).toBeGreaterThan(l5);
      expect(d6, `${name} dark 600 below 500`).toBeLessThan(d5);
      expect(d4, `${name} dark 400 above 500`).toBeGreaterThan(d5);
    }
  });
  it("the steps equal those of a brand that writes the same pair as the ladder's seed (the long form)", async () => {
    const long = await run({ ...theme, brands: { ocean: { colors: { brand: { ladder: ["#0369a1", "#7dd3fc"] } } } } });
    const short = await run(theme);
    const steps = (t: string) => [...t.matchAll(/--bp-color-brand(-complement)?-\d+: [^;]+;/g)].map((m) => m[0]);
    expect(steps(sheetOf(short))).toEqual(steps(sheetOf(long)));
  });
  it("a member lowered to fit sRGB only under the brand gets its note", async () => {
    const r = await run(theme);
    expect(r.messages.some((m: R) => m.code === "value.mapped-srgb" && String(m.path).startsWith("brands.ocean"))).toBe(true);
  });
});

describe("a pair over a token whose dark value sits in modes.theme.dark", () => {
  const withDark = (ladder: boolean) => ({ modes: { theme: ["light", "dark"] }, colors: { brand: { base: "#0d9488", ...(ladder && { ladder: true }), modes: { theme: { dark: "#5eead4" } } } } });
  for (const ladder of [false, true])
    it(`the brand's pair gives the dark value too, with no warning${ladder ? " (a ladder)" : ""}`, async () => {
      const r = await run({ ...withDark(ladder), brands: { ocean: { colors: { brand: ["#0369a1", "#7dd3fc"] } } } });
      expect(r.messages.filter((m: R) => m.code === "merge.hidden-base")).toEqual([]);
      const [, d] = ocean(sheetOf(r), "brand");
      expect(d).toBeCloseTo(L("oklch(0.8276 0 0)"), 3); // #7dd3fc's lightness, not #5eead4's (0.8549)
    });
  it("a child theme's pair too", async () => {
    const r = await build({ extends: { format: 2, ...withDark(true) }, colors: { brand: ["#0369a1", "#7dd3fc"] } } as never, { prefix: "bp", adapters: [{ use: "css" }] } as never, { adapters: { css } } as never);
    expect(r.messages.filter((m: R) => m.level === "error" || m.code === "merge.hidden-base")).toEqual([]);
    const text = sheetOf(r);
    expect(text).toContain("oklch(0.8276");
    expect(text).not.toContain("oklch(0.8549");
  });
});

describe("the brand's own seeds and the parent's ladder settings", () => {
  it("brand 500 is the brand's seed in both modes", async () => {
    const [l, d] = ocean(sheetOf(await run(theme)), "brand-500");
    expect(l).toBeCloseTo(0.5, 3);
    expect(d).toBeCloseTo(0.8276, 3);
  });
  it("{ ladder: [l, d] } in a child keeps the parent's ladder settings, as the bare pair does", async () => {
    const parent = { format: 2, modes: { theme: ["light", "dark"] }, colors: { brand: { base: "#0d9488", ladder: { anchor: 600 } } } };
    const cfg = { prefix: "bp", adapters: [{ use: "css" }] } as never;
    const bare = await build({ extends: parent, colors: { brand: ["#0369a1", "#7dd3fc"] } } as never, cfg, { adapters: { css } } as never);
    const long = await build({ extends: parent, colors: { brand: { ladder: ["#0369a1", "#7dd3fc"] } } } as never, cfg, { adapters: { css } } as never);
    const steps = (t: string) => [...t.matchAll(/--bp-color-brand-\d+: [^;]+;/g)].map((m) => m[0]);
    expect(steps(sheetOf(long))).toEqual(steps(sheetOf(bare)));
    expect(sheetOf(bare)).toContain("--bp-color-brand-600: oklch(0.5 "); // anchor 600 kept: the seed sits at 600
  });
});
