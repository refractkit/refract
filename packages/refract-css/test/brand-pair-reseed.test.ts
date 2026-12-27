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
